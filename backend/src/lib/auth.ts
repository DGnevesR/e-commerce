import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { db } from "../db/client.ts";
import { sessions, users } from "../db/schema.ts";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "vestra_session";
const SESSION_DAYS = 30;

/** scrypt com sal aleatório: "salt:hash" em hex. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [saltHex, hashHex] = stored.split(":");
  const hash = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && timingSafeEqual(expected, hash);
}

export async function startSession(reply: FastifyReply, userId: number) {
  const id = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ id, userId, expiresAt });
  reply.setCookie(SESSION_COOKIE, id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
  });
}

export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const id = req.cookies[SESSION_COOKIE];
  if (id) await db.delete(sessions).where(eq(sessions.id, id));
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
}

/** Usuário da sessão atual (ou null). */
export async function currentUser(req: FastifyRequest) {
  const id = req.cookies[SESSION_COOKIE];
  if (!id) return null;
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, body: users.body })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0] ?? null;
}

export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const user = await currentUser(req);
  if (!user) {
    reply.code(401).send({ error: "Entre na sua conta para continuar." });
    return null;
  }
  return user;
}
