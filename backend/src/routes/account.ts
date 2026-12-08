import { isEmail } from "@/lib/validators";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.ts";
import { carts, favorites, products, users } from "../db/schema.ts";
import { currentUser, endSession, hashPassword, requireUser, startSession, verifyPassword } from "../lib/auth.ts";

const email = z.string().trim().toLowerCase().refine(isEmail, "E-mail inválido.");
const password = z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(128);
const cartLine = z.object({ productId: z.string(), color: z.string().max(40), size: z.string().max(4), qty: z.number().int().min(1).max(10) });
const authLimit = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

export async function accountRoutes(app: FastifyInstance) {
  app.post("/api/auth/register", authLimit, async (req, reply) => {
    const body = z.object({ name: z.string().trim().min(2).max(80), email, password }).parse(req.body);
    const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, body.email)).limit(1);
    if (exists.length) return reply.code(409).send({ error: "Já existe uma conta com esse e-mail." });
    const [user] = await db
      .insert(users)
      .values({ name: body.name, email: body.email, passwordHash: await hashPassword(body.password) })
      .returning({ id: users.id, name: users.name, email: users.email });
    await startSession(reply, user.id);
    return reply.code(201).send({ user });
  });

  app.post("/api/auth/login", authLimit, async (req, reply) => {
    const body = z.object({ email, password: z.string().min(1) }).parse(req.body);
    const [user] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
    // Mesma mensagem para e-mail e senha errados (não revela quem tem conta).
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return reply.code(401).send({ error: "E-mail ou senha incorretos." });
    }
    await startSession(reply, user.id);
    return { user: { id: user.id, name: user.name, email: user.email, body: user.body } };
  });

  app.post("/api/auth/logout", async (req, reply) => {
    await endSession(req, reply);
    return { ok: true };
  });

  app.get("/api/auth/me", async (req) => ({ user: await currentUser(req) }));

  app.put("/api/me/body", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const body = z
      .object({ sex: z.enum(["feminino", "masculino"]), height: z.number().int().min(140).max(210), weight: z.number().int().min(40).max(160) })
      .parse(req.body);
    await db.update(users).set({ body }).where(eq(users.id, user.id));
    return { body };
  });

  // Sacola da conta: o site mescla a sacola local com esta ao entrar.
  app.get("/api/cart", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const [row] = await db.select().from(carts).where(eq(carts.userId, user.id)).limit(1);
    return { items: row?.items ?? [] };
  });

  app.put("/api/cart", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const { items } = z.object({ items: z.array(cartLine).max(50) }).parse(req.body);
    const known = new Set((await db.select({ id: products.id }).from(products)).map((p) => p.id));
    const clean = items.filter((i) => known.has(i.productId));
    await db
      .insert(carts)
      .values({ userId: user.id, items: clean, updatedAt: new Date() })
      .onConflictDoUpdate({ target: carts.userId, set: { items: clean, updatedAt: new Date() } });
    return { items: clean };
  });

  app.get("/api/favorites", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const rows = await db.select({ id: favorites.productId }).from(favorites).where(eq(favorites.userId, user.id));
    return { ids: rows.map((r) => r.id) };
  });

  app.put("/api/favorites", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const { ids } = z.object({ ids: z.array(z.string()).max(200) }).parse(req.body);
    const known = new Set((await db.select({ id: products.id }).from(products)).map((p) => p.id));
    await db.transaction(async (tx) => {
      await tx.delete(favorites).where(eq(favorites.userId, user.id));
      const rows = [...new Set(ids)].filter((id) => known.has(id)).map((productId) => ({ userId: user.id, productId }));
      if (rows.length) await tx.insert(favorites).values(rows);
    });
    return { ids };
  });
}
