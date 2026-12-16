import { DyrectedError } from "../utils/errors.js";

/**
 * A request the service layer refused. `body` is exactly what the HTTP API
 * answers with, so a controller can return it unchanged and in-process callers
 * can read the same `code` and `fields` an HTTP client would.
 */
export class ServiceError extends DyrectedError {
  readonly body: { error?: true; message: string; code?: string; fields?: string[] };

  constructor(statusCode: 400 | 403 | 404 | 500, body: ServiceError["body"]) {
    super(body.message, statusCode);
    this.name = "ServiceError";
    this.body = body;
    Object.setPrototypeOf(this, ServiceError.prototype);
  }
}
