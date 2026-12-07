import "server-only";

import { compare, hash } from "bcryptjs";

// bcryptjs is pure JS; cost 12 took several hundred ms on serverless CPUs.
// Lobby passwords are short-lived, so 10 keeps hashing fast while staying
// slow enough to resist brute force. Existing cost-12 hashes still verify.
const BCRYPT_COST = 10;

export function hashLobbyPassword(password: string) {
  return hash(password, BCRYPT_COST);
}

export function verifyLobbyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}
