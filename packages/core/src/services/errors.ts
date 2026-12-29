import { DyrectedError } from "../utils/errors.js";

/**
 * A request the service layer refused. `body` is exactly what the HTTP API
 * answers with, so a controller can return it unchanged and in-process callers
 * can read the same `code` and `fields` an HTTP client would.
 */
/** A field that stops a trashed document being restored, because something else already holds its value. */
export interface RestoreConflict {
  field: string;
  value: unknown;
  /** The document that holds the value now. */
  existingDocId?: string;
}

export interface FieldValidationIssue {
  field: string;
  message: string;
}

export class ServiceError extends DyrectedError {
  readonly body: {
    error?: true;
    message: string;
    code?: string;
    fields?: string[];
    errors?: FieldValidationIssue[];
    conflicts?: RestoreConflict[];
  };

  constructor(statusCode: 400 | 403 | 404 | 409 | 413 | 415 | 500, body: ServiceError["body"]) {
    super(body.message, statusCode);
    this.name = "ServiceError";
    this.body = body;
    Object.setPrototypeOf(this, ServiceError.prototype);
  }
}
