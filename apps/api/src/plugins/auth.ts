import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest, onRequestAsyncHookHandler } from "fastify";
import { RateLimitedError, UnauthorizedError } from "../errors.ts";
import type { AuthContext } from "../ports.ts";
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

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time comparison (hashing first makes the lengths equal, so length doesn't leak either). */
export function keyMatches(given: string, expected: string): boolean {
  return given.length > 0 && timingSafeEqual(digest(given), digest(expected));
}

/**
 * onRequest hook: one API key for the whole API (SENTINELGATE_API_KEY), held only by the owner's own apps.
 * Runs before the body is read or validated, so a bad key always gets 401 (never a 400 that hints the route works).
 */
export function apiKeyAuth(opts: {
  apiKey: string;
  orgId: string;
  limiter: SlidingWindowLimiter;
  authFailLimiter: SlidingWindowLimiter;
}): onRequestAsyncHookHandler {
  const ctx: AuthContext = { orgId: opts.orgId };
  return async function authenticate(req, reply) {
    if (!keyMatches(bearerToken(req), opts.apiKey)) {
      // Slow down key guessing per client IP (in memory only, never stored).
      const r = opts.authFailLimiter.hit(`ip:${req.ip}`);
      if (!r.allowed) throw new RateLimitedError("Too many failed authentication attempts", r.retryAfterSec);
      throw new UnauthorizedError();
    }
    const r = opts.limiter.hit("api");
    setRateHeaders(reply, r);
    if (!r.allowed) throw new RateLimitedError(`Rate limit of ${r.limit} requests per minute exceeded`, r.retryAfterSec);
    req.auth = ctx;
  };
}

/** For handlers behind apiKeyAuth: the auth context, or a 401 if the hook wasn't applied. */
export function requireAuth(req: FastifyRequest): AuthContext {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth;
}
