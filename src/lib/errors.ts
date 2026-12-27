export class ApiError extends Error {
  readonly status: number;
  /** Neon Auth names its failures, for example EMAIL_NOT_VERIFIED. */
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** The person stopped it, or signed out while it was running. There is nothing to report. */
export class Cancelled extends Error {}

/** The request may or may not have arrived, so repeating it could do the same thing twice. */
export function isUncertain(error: unknown) {
  return !(error instanceof Cancelled) && (!(error instanceof ApiError) || error.code === "TIMEOUT" || error.status >= 502);
}

export function message(error: unknown) {
  if (error instanceof Cancelled) return "";
  return error instanceof ApiError ? error.message : "Couldn’t connect to ShelfHub. Check your connection and try again.";
}
