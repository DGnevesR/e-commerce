import { rules, site } from "@/data/site";
import { measurements, recommendedSize } from "@/lib/body";
import { computeTotals, validateCoupon } from "@/lib/pricing";
import { isValidCep, onlyDigits, quoteShipping } from "@/lib/shipping";
import { isEmail, isValidCpf } from "@/lib/validators";
import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.ts";
import { carts, newsletter, orders, stock } from "../db/schema.ts";
import { currentUser, requireUser } from "../lib/auth.ts";
import { loadCatalog } from "../lib/catalog.ts";
import { lookupCep } from "../lib/cep.ts";
import { pixPayload } from "../lib/pix.ts";

const PIX_KEY = process.env.PIX_KEY ?? "pix@vestra.com.br";
const cents = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;

const OrderInput = z.object({
  items: z
    .array(z.object({ productId: z.string(), color: z.string().max(40), size: z.string().max(4), qty: z.number().int().min(1).max(10) }))
    .min(1)
    .max(30),
  customer: z.object({
    name: z.string().trim().min(5).max(80),
    email: z.string().trim().toLowerCase().refine(isEmail, "E-mail inválido."),
    cpf: z.string().refine(isValidCpf, "CPF inválido."),
    phone: z.string().refine((v) => onlyDigits(v).length >= 10, "Telefone inválido."),
  }),
  address: z.object({
    cep: z.string().refine(isValidCep, "CEP inválido."),
    street: z.string().trim().min(3).max(120),
    number: z.string().trim().min(1).max(10),
    complement: z.string().trim().max(60).optional(),
    district: z.string().trim().min(2).max(60),
    city: z.string().trim().min(2).max(60),
    uf: z.string().length(2),
  }),
  shippingId: z.enum(["pac", "sedex", "retirada"]),
  coupon: z.string().max(20).nullable().optional(),
  // Cartão: só "token" e últimos dígitos — dados do cartão nunca chegam aqui
  // (no gateway real, o navegador tokeniza direto no PSP).
  payment: z.discriminatedUnion("method", [
    z.object({ method: z.literal("pix") }),
    z.object({ method: z.literal("boleto") }),
    z.object({ method: z.literal("cartao"), installments: z.number().int().min(1).max(rules.maxInstallments), last4: z.string().regex(/^\d{4}$/), brand: z.string().max(20) }),
  ]),
});

function orderNumber() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `VST-${ymd}-${randomBytes(2).toString("hex").toUpperCase()}`;
}

export async function checkoutRoutes(app: FastifyInstance) {
  // Cotação: confere o CEP no ViaCEP e devolve o local de entrega junto com as opções.
  // Se o ViaCEP estiver fora do ar, cota normalmente e `location` vem nulo.
  app.post("/api/shipping/quote", async (req, reply) => {
    const { cep, subtotal } = z.object({ cep: z.string().refine(isValidCep, "CEP inválido."), subtotal: z.number().min(0).default(0) }).parse(req.body);
    const found = await lookupCep(onlyDigits(cep));
    if (found.status === "notfound") return reply.code(404).send({ error: "CEP não encontrado." });
    return {
      location: found.status === "ok" ? found.address : null,
      options: quoteShipping(cep).map((o) => ({ ...o, price: o.id === "pac" && subtotal >= rules.freeShippingFrom ? 0 : o.price })),
    };
  });

  // Endereço pelo CEP (ViaCEP, serviço público). Falha → o site deixa preencher à mão.
  app.get<{ Params: { cep: string } }>("/api/cep/:cep", async (req, reply) => {
    const cep = onlyDigits(req.params.cep);
    if (cep.length !== 8) return reply.code(400).send({ error: "CEP inválido." });
    const found = await lookupCep(cep);
    if (found.status === "notfound") return reply.code(404).send({ error: "CEP não encontrado." });
    if (found.status === "unavailable") return reply.code(503).send({ error: "Busca de CEP indisponível. Preencha o endereço." });
    return found.address;
  });

  app.post("/api/coupons/validate", async (req) => {
    const { code, subtotal } = z.object({ code: z.string().max(20), subtotal: z.number().min(0) }).parse(req.body);
    return validateCoupon(code, subtotal);
  });

  app.get("/api/size", async (req) => {
    const b = z
      .object({ sex: z.enum(["feminino", "masculino"]), height: z.coerce.number().min(140).max(210), weight: z.coerce.number().min(40).max(160) })
      .parse(req.query);
    return { top: recommendedSize(b, "top"), bottom: recommendedSize(b, "bottom"), measurements: measurements(b) };
  });

  app.post("/api/newsletter", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req) => {
    const { email } = z.object({ email: z.string().trim().toLowerCase().refine(isEmail, "E-mail inválido.") }).parse(req.body);
    await db.insert(newsletter).values({ email }).onConflictDoNothing();
    return { ok: true, coupon: "BEMVINDO10" };
  });

  app.post("/api/orders", { config: { rateLimit: { max: 15, timeWindow: "1 minute" } } }, async (req, reply) => {
    const input = OrderInput.parse(req.body);
    const user = await currentUser(req);
    const catalog = await loadCatalog();
    const find = (id: string) => catalog.find((p) => p.id === id);

    // Preço e frete SEMPRE calculados aqui (nunca confiar no valor que vem do navegador).
    for (const it of input.items) {
      const p = find(it.productId);
      if (!p) return reply.code(400).send({ error: "Produto não encontrado." });
      if (!p.colors.some((c) => c.name === it.color)) return reply.code(400).send({ error: `Cor indisponível: ${p.name}.` });
    }
    if ((await lookupCep(onlyDigits(input.address.cep))).status === "notfound") return reply.code(400).send({ error: "CEP não encontrado." });
    const option = quoteShipping(input.address.cep).find((o) => o.id === input.shippingId)!;
    const lines = input.items.map((i, k) => ({ ...i, key: String(k) }));
    const t = computeTotals(lines, find, input.coupon ?? null, option);
    const coupon = input.coupon && validateCoupon(input.coupon, t.subtotal).ok ? input.coupon.toUpperCase() : null;
    const amount = input.payment.method === "pix" ? t.pix : t.total;
    if (input.payment.method === "cartao" && input.payment.installments > t.installments.count) {
      return reply.code(400).send({ error: `Máximo de ${t.installments.count}x para este valor.` });
    }

    const number = orderNumber();
    const payment =
      input.payment.method === "pix"
        ? { method: "pix", status: "aguardando", payload: pixPayload({ key: PIX_KEY, amount, merchant: site.name, city: "SAO PAULO", txid: number }), expiresAt: new Date(Date.now() + 30 * 60e3).toISOString() }
        : input.payment.method === "boleto"
          ? { method: "boleto", status: "aguardando", line: `34191.79001 01043.510047 91020.150008 1 ${String(cents(amount)).padStart(10, "0")}`, dueDays: 3 }
          : { method: "cartao", status: "aprovado", installments: input.payment.installments, brand: input.payment.brand, last4: input.payment.last4 };

    try {
      const order = await db.transaction(async (tx) => {
        // Baixa de estoque atômica: só desconta se ainda houver quantidade.
        for (const it of input.items) {
          const res = await tx
            .update(stock)
            .set({ qty: sql`${stock.qty} - ${it.qty}` })
            .where(and(eq(stock.productId, it.productId), eq(stock.size, it.size), gte(stock.qty, it.qty)))
            .returning({ qty: stock.qty });
          if (!res.length) throw new Error(`Sem estoque: ${find(it.productId)!.name} tamanho ${it.size}.`);
        }
        const [row] = await tx
          .insert(orders)
          .values({
            number,
            userId: user?.id ?? null,
            email: input.customer.email,
            customer: { ...input.customer, cpf: `***.${onlyDigits(input.customer.cpf).slice(3, 6)}.***-**` },
            address: input.address,
            items: input.items.map((i) => {
              const p = find(i.productId)!;
              return { ...i, name: p.name, price: p.price, image: p.colors.find((c) => c.name === i.color)?.images?.[0] ?? p.images[0] };
            }),
            subtotalCents: cents(t.subtotal),
            discountCents: cents(t.discount),
            shippingCents: cents(t.shipping ?? 0),
            totalCents: cents(amount),
            coupon,
            paymentMethod: input.payment.method,
            payment,
            status: input.payment.method === "cartao" ? "pago" : "aguardando pagamento",
          })
          .returning();
        if (user) await tx.delete(carts).where(eq(carts.userId, user.id));
        return row;
      });
      return reply.code(201).send(serialize(order));
    } catch (e) {
      const msg = e instanceof Error && e.message.startsWith("Sem estoque") ? e.message : null;
      if (msg) return reply.code(409).send({ error: msg });
      throw e;
    }
  });

  app.get("/api/orders", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const rows = await db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.createdAt)).limit(50);
    return { orders: rows.map(serialize) };
  });

  app.get<{ Params: { number: string } }>("/api/orders/:number", async (req, reply) => {
    const user = await currentUser(req);
    const { email } = z.object({ email: z.string().optional() }).parse(req.query);
    const [row] = await db.select().from(orders).where(eq(orders.number, req.params.number)).limit(1);
    const allowed = row && ((user && row.userId === user.id) || (email && email.toLowerCase() === row.email));
    if (!allowed) return reply.code(404).send({ error: "Pedido não encontrado." });
    return serialize(row);
  });
}

function serialize(o: typeof orders.$inferSelect) {
  return {
    number: o.number,
    status: o.status,
    createdAt: o.createdAt,
    email: o.email,
    items: o.items,
    address: o.address,
    subtotal: reais(o.subtotalCents),
    discount: reais(o.discountCents),
    shipping: reais(o.shippingCents),
    total: reais(o.totalCents),
    coupon: o.coupon,
    payment: o.payment,
  };
}
