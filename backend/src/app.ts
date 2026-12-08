import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyError } from "fastify";
import { ZodError } from "zod";
import { accountRoutes } from "./routes/account.ts";
import { catalogRoutes } from "./routes/catalog.ts";
import { checkoutRoutes } from "./routes/checkout.ts";

export async function buildApp({ logger = true } = {}) {
  const app = Fastify({ logger: logger ? { level: process.env.LOG_LEVEL ?? "info" } : false, trustProxy: true });

  await app.register(cookie);
  // O site chama a API pelo próprio domínio (rewrite do Next); CORS só para chamadas diretas.
  await app.register(cors, { origin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(","), credentials: true });
  await app.register(rateLimit, { global: false });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: err.issues[0]?.message ?? "Dados inválidos.", fields: err.issues.map((i) => i.path.join(".")) });
    }
    if (err.statusCode === 429) return reply.code(429).send({ error: "Muitas tentativas. Aguarde um minuto." });
    req.log.error(err);
    return reply.code(err.statusCode ?? 500).send({ error: err.statusCode && err.statusCode < 500 ? err.message : "Erro interno. Tente de novo." });
  });

  app.get("/api/health", async () => ({ ok: true, time: new Date().toISOString() }));
  await app.register(catalogRoutes);
  await app.register(accountRoutes);
  await app.register(checkoutRoutes);
  return app;
}
