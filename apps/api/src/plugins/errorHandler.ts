import type { FastifyError, FastifyInstance } from "fastify";
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from "fastify-type-provider-zod";
import type { ErrorResponse } from "@sentinelgate/shared";
import { AppError, NotFoundError } from "../errors.ts";

const body = (code: string, message: string): ErrorResponse => ({ error: { code, message } });

/** The one place where errors become HTTP responses. Internal details never reach clients. */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).headers(err.headers).send(body(err.code, err.message));
    }
    if (hasZodFastifySchemaValidationErrors(err)) {
      const issue = err.validation[0];
      const path = issue?.instancePath.replace(/^\//, "").replace(/\//g, ".") || err.validationContext || "body";
      return reply.status(400).send(body("invalid_request", `${path}: ${issue?.message ?? "invalid value"}`));
    }
    if (isResponseSerializationError(err)) {
      req.log.error({ err }, "response did not match its schema");
      return reply.status(500).send(body("internal_error", "Internal server error"));
    }
    // Fastify's own client errors: malformed JSON (400), body too large (413), wrong content type (415)...
    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
      return reply.status(err.statusCode).send(body(err.code?.toLowerCase() ?? "bad_request", err.message));
    }
    req.log.error({ err }, "unhandled error");
    return reply.status(500).send(body("internal_error", "Internal server error"));
  });

  app.setNotFoundHandler(() => {
    throw new NotFoundError();
  });
}
