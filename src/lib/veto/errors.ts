import type { VetoErrorCode } from "./types";

export class VetoError extends Error {
  readonly code: VetoErrorCode;

  constructor(code: VetoErrorCode) {
    super(code);
    this.code = code;
    this.name = "VetoError";
  }
}
