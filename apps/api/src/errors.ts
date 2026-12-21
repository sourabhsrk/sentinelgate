/** Typed HTTP errors. Throw them anywhere; plugins/errorHandler.ts turns them into responses. */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string | number> = {},
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code = "invalid_request") {
    super(400, code, message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Missing, invalid or revoked API key") {
    super(401, "unauthorized", message);
  }
}

export class RateLimitedError extends AppError {
  constructor(message: string, retryAfterSec: number) {
    super(429, "rate_limited", message, { "retry-after": retryAfterSec });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Route not found") {
    super(404, "not_found", message);
  }
}
