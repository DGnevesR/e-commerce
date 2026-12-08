// Testes de ponta a ponta da API com banco em memória.
// Uso: npm test
import "./test-env.ts";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { buildApp } from "./app.ts";
import { seed } from "./db/seed.ts";
import { crc16, pixPayload } from "./lib/pix.ts";

let app: Awaited<ReturnType<typeof buildApp>>;
before(async () => {
  await seed();
  app = await buildApp({ logger: false });
});
after(() => app.close());

const json = (r: { body: string }) => JSON.parse(r.body);

test("lista o drop 001 com estoque", async () => {
  const r = await app.inject({ url: "/api/products?colecao=drop-001" });
  assert.equal(r.statusCode, 200);
  const body = json(r);
  assert.equal(body.total, 4);
  assert.ok(body.items[0].sizes.length > 0);
});

test("cadastro, sessão por cookie e login errado", async () => {
  const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { name: "Cliente Teste", email: "teste@exemplo.com", password: "senha-forte-123" } });
  assert.equal(reg.statusCode, 201);
  const cookie = reg.cookies.find((c) => c.name === "vestra_session");
  assert.ok(cookie?.httpOnly);
  const me = await app.inject({ url: "/api/auth/me", cookies: { vestra_session: cookie!.value } });
  assert.equal(json(me).user.email, "teste@exemplo.com");
  const bad = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "teste@exemplo.com", password: "errada" } });
  assert.equal(bad.statusCode, 401);
});

test("pedido calcula preço no servidor, baixa estoque e gera PIX válido", async () => {
  const list = json(await app.inject({ url: "/api/products?colecao=drop-001" })).items;
  const tee = list.find((p: { tryOn?: string }) => p.tryOn === "tee");
  const size = tee.sizes.find((s: { stock: number }) => s.stock > 0);
  const order = await app.inject({
    method: "POST",
    url: "/api/orders",
    payload: {
      items: [{ productId: tee.id, color: tee.colors[0].name, size: size.label, qty: 1 }],
      customer: { name: "Cliente Teste", email: "teste@exemplo.com", cpf: "529.982.247-25", phone: "(11) 99999-0000" },
      address: { cep: "01310-100", street: "Av. Exemplo", number: "100", district: "Centro", city: "São Paulo", uf: "SP" },
      shippingId: "pac",
      payment: { method: "pix" },
    },
  });
  assert.equal(order.statusCode, 201, order.body);
  const o = json(order);
  assert.equal(o.subtotal, tee.price);
  const payload: string = o.payment.payload;
  assert.equal(crc16(payload.slice(0, -4)), payload.slice(-4));
  const after = json(await app.inject({ url: `/api/products/${tee.slug}` }));
  assert.equal(after.sizes.find((s: { label: string }) => s.label === size.label).stock, size.stock - 1);
});

test("recusa CPF inválido e pedido sem estoque", async () => {
  const list = json(await app.inject({ url: "/api/products?colecao=drop-001" })).items;
  const p = list[0];
  const empty = p.sizes.find((s: { stock: number }) => s.stock === 0) ?? p.sizes[0];
  const base = {
    customer: { name: "Cliente Teste", email: "teste@exemplo.com", cpf: "111.111.111-11", phone: "(11) 99999-0000" },
    address: { cep: "01310-100", street: "Av. Exemplo", number: "100", district: "Centro", city: "São Paulo", uf: "SP" },
    shippingId: "pac",
    payment: { method: "pix" },
  };
  const cpf = await app.inject({ method: "POST", url: "/api/orders", payload: { ...base, items: [{ productId: p.id, color: p.colors[0].name, size: empty.label, qty: 1 }] } });
  assert.equal(cpf.statusCode, 400);
  const stock = await app.inject({
    method: "POST",
    url: "/api/orders",
    payload: { ...base, customer: { ...base.customer, cpf: "529.982.247-25" }, items: [{ productId: p.id, color: p.colors[0].name, size: empty.label, qty: 10 }] },
  });
  assert.equal(stock.statusCode, 409);
});

test("PIX segue o formato BR Code", () => {
  const p = pixPayload({ key: "pix@vestra.com.br", amount: 142.4, merchant: "VESTRA", city: "SAO PAULO", txid: "VST-1" });
  assert.ok(p.startsWith("000201"));
  assert.ok(p.includes("br.gov.bcb.pix"));
  assert.ok(p.includes("5406142.40"));
});
