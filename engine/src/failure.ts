import type { ProtocolError } from "@explore/protocol";

/** Thrown inside the engine; turned into a protocol error response at the edge. */
export class Failure extends Error {
  constructor(
    readonly code: ProtocolError["code"],
    message: string,
    readonly issues?: string[],
  ) {
    super(message);
  }

  toError(): ProtocolError {
    return { code: this.code, message: this.message, ...(this.issues?.length ? { issues: this.issues } : {}) };
  }
}

export const invalid = (message: string, issues?: string[]) => new Failure("invalid", message, issues);
export const notFound = (message: string) => new Failure("not_found", message);
