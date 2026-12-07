import "server-only";

import { compare, hash } from "bcryptjs";

const BCRYPT_COST = 12;

export function hashLobbyPassword(password: string) {
  return hash(password, BCRYPT_COST);
}

export function verifyLobbyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}
