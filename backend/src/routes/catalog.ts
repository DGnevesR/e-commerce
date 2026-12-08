import { collectionRule, discountPct } from "@/lib/catalog";
import { searchProducts } from "@/lib/search";
import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.ts";
import { reviews } from "../db/schema.ts";
import { requireUser } from "../lib/auth.ts";
import { loadCatalog, loadProduct } from "../lib/catalog.ts";

const SORTS = {
  relevancia: () => 0,
  novidades: (a, b) => Number(!!b.isNew) - Number(!!a.isNew),
  vendidos: (a, b) => b.sold - a.sold,
  "menor-preco": (a, b) => a.price - b.price,
  "maior-preco": (a, b) => b.price - a.price,
  desconto: (a, b) => discountPct(b) - discountPct(a),
} satisfies Record<string, (a: Awaited<ReturnType<typeof loadCatalog>>[number], b: Awaited<ReturnType<typeof loadCatalog>>[number]) => number>;

export async function catalogRoutes(app: FastifyInstance) {
  app.get("/api/products", async (req) => {
    const q = z
      .object({
        colecao: z.string().optional(),
        q: z.string().max(80).optional(),
        ordem: z.enum(Object.keys(SORTS) as [keyof typeof SORTS]).default("relevancia"),
        limite: z.coerce.number().int().min(1).max(100).default(48),
        pagina: z.coerce.number().int().min(1).default(1),
      })
      .parse(req.query);
    let list = await loadCatalog();
    if (q.colecao) {
      const rule = collectionRule(q.colecao);
      list = rule ? list.filter(rule) : [];
    }
    if (q.q) list = searchProducts(list, q.q);
    list = [...list].sort(SORTS[q.ordem]);
    const start = (q.pagina - 1) * q.limite;
    return { total: list.length, pagina: q.pagina, items: list.slice(start, start + q.limite) };
  });

  app.get<{ Params: { slug: string } }>("/api/products/:slug", async (req, reply) => {
    const p = await loadProduct(req.params.slug);
    if (!p) return reply.code(404).send({ error: "Produto não encontrado." });
    return p;
  });

  app.get<{ Params: { slug: string } }>("/api/products/:slug/reviews", async (req, reply) => {
    const p = await loadProduct(req.params.slug);
    if (!p) return reply.code(404).send({ error: "Produto não encontrado." });
    const rows = await db.select().from(reviews).where(eq(reviews.productId, p.id)).orderBy(desc(reviews.createdAt)).limit(50);
    return rows.map(({ userId: _u, ...r }) => r);
  });

  app.post<{ Params: { slug: string } }>("/api/products/:slug/reviews", async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    const p = await loadProduct(req.params.slug);
    if (!p) return reply.code(404).send({ error: "Produto não encontrado." });
    const body = z
      .object({ rating: z.number().int().min(1).max(5), text: z.string().trim().min(10).max(1000), size: z.string().max(4).optional() })
      .parse(req.body);
    const [row] = await db
      .insert(reviews)
      .values({ productId: p.id, userId: user.id, author: user.name.split(" ")[0], ...body })
      .returning();
    return reply.code(201).send(row);
  });
}
