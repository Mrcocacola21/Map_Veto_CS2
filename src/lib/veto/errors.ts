import type { Bo3VetoErrorCode } from "./types";

export class Bo3VetoError extends Error {
  readonly code: Bo3VetoErrorCode;

  constructor(code: Bo3VetoErrorCode) {
    super(code);
    this.code = code;
    this.name = "Bo3VetoError";
  }
}
