import { buildApp } from "./app.ts";
import { seed } from "./db/seed.ts";

// Garante tabelas e catálogo antes de abrir a porta.
const count = await seed();
const app = await buildApp();
const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: process.env.HOST ?? "127.0.0.1" });
app.log.info(`API pronta em http://localhost:${port} (${count} produtos)`);
