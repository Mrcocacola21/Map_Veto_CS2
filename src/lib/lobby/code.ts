import "server-only";

import { randomInt } from "node:crypto";

const LOBBY_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOBBY_CODE_LENGTH = 6;

const LOBBY_CODE_PATTERN = /^[A-Z0-9]{6}$/;

export function generateLobbyCode() {
  return Array.from(
    { length: LOBBY_CODE_LENGTH },
    () => LOBBY_CODE_ALPHABET[randomInt(LOBBY_CODE_ALPHABET.length)],
  ).join("");
}

export function normalizeLobbyCode(value: string) {
  const code = value.trim().toUpperCase();

  return LOBBY_CODE_PATTERN.test(code) ? code : null;
}
