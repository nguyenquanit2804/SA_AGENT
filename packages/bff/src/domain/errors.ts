// Domain errors raised by repositories and services. They carry no HTTP knowledge; the http
// layer maps each class to a status code (see http/server.ts).

export abstract class AppError extends Error {
  abstract readonly code: string;
  constructor(
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** The request is malformed (bad ID, unknown view, invalid body). */
export class BadRequestError extends AppError {
  readonly code = "BAD_REQUEST";
}

/** A workspace, change set, view or flow does not exist. */
export class NotFoundError extends AppError {
  readonly code = "NOT_FOUND";
}

/** The request is outside what this server may touch (paths outside the allowed roots). */
export class ForbiddenError extends AppError {
  readonly code = "FORBIDDEN";
}

/** The request clashes with the current state (a change set with the same ID already exists). */
export class ConflictError extends AppError {
  readonly code = "CONFLICT";
}

/** An upstream service the server calls (the AI provider) failed or answered unusably. */
export class BadGatewayError extends AppError {
  readonly code = "BAD_GATEWAY";
}

/** Stored data cannot be processed (model or change set fails its schema). */
export class UnprocessableError extends AppError {
  readonly code = "UNPROCESSABLE";
}
