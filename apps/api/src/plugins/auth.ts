import type { FastifyReply, FastifyRequest, onRequestAsyncHookHandler } from "fastify";
import { hashApiKey, looksLikeApiKey } from "@sentinelgate/db";
import { RateLimitedError, UnauthorizedError } from "../errors.ts";
import type { AuthContext, KeyStore } from "../ports.ts";
import type { RateLimitResult, SlidingWindowLimiter } from "../services/rateLimiter.ts";

declare module "fastify" {
  interface FastifyRequest {
    /** Set by the API-key hook on authenticated routes. */
    auth?: AuthContext;
  }
}

function setRateHeaders(reply: FastifyReply, r: RateLimitResult) {
  reply.header("x-ratelimit-limit", r.limit).header("x-ratelimit-remaining", r.remaining);
}

export function bearerToken(req: FastifyRequest): string {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/**
 * onRequest hook: runs before the body is read or validated, so bad keys are
 * rejected cheaply and always get 401 (never a 400 that hints the route works).
 */
export function apiKeyAuth(opts: {
  keys: KeyStore;
  keyLimiter: SlidingWindowLimiter;
  authFailLimiter: SlidingWindowLimiter;
}): onRequestAsyncHookHandler {
  return async function authenticate(req, reply) {
    const token = bearerToken(req);
    const ctx = looksLikeApiKey(token) ? await opts.keys.resolve(hashApiKey(token)) : null;
    if (!ctx) {
      // Slow down key guessing per client IP.
      const r = opts.authFailLimiter.hit(`ip:${req.ip}`);
      if (!r.allowed) throw new RateLimitedError("Too many failed authentication attempts", r.retryAfterSec);
      throw new UnauthorizedError();
    }
    const r = opts.keyLimiter.hit(`key:${ctx.apiKeyId}`);
    setRateHeaders(reply, r);
    if (!r.allowed) throw new RateLimitedError(`Rate limit of ${r.limit} requests per minute exceeded`, r.retryAfterSec);
    req.auth = ctx;
    opts.keys.touch(ctx.apiKeyId);
  };
}

/** For handlers behind apiKeyAuth: the auth context, or a 401 if the hook wasn't applied. */
export function requireAuth(req: FastifyRequest): AuthContext {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth;
}
