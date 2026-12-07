import "server-only";

import type { JoinLobbyErrorCode } from "./join-state";

export type LobbyJoinRole = "CAPTAIN_A" | "CAPTAIN_B" | "OBSERVER";

export type CaptainInviteRequest =
  | {
      role: "CAPTAIN_A" | "CAPTAIN_B";
      token: string;
      type: "captain";
    }
  | {
      type: "invalid";
    }
  | {
      role: "OBSERVER";
      type: "observer";
    };

const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function parseCaptainInviteRequest(
  seat: string | undefined,
  token: string | undefined,
): CaptainInviteRequest {
  if (!seat && !token) {
    return { role: "OBSERVER", type: "observer" };
  }

  if (!seat || !token || !INVITE_TOKEN_PATTERN.test(token)) {
    return { type: "invalid" };
  }

  if (seat === "A") {
    return { role: "CAPTAIN_A", token, type: "captain" };
  }

  if (seat === "B") {
    return { role: "CAPTAIN_B", token, type: "captain" };
  }

  return { type: "invalid" };
}

function getSingleFormValue(formData: FormData, field: string) {
  const values = formData.getAll(field);

  return values.length === 1 && typeof values[0] === "string"
    ? values[0]
    : undefined;
}

export function parseCaptainInviteFormData(formData: FormData) {
  const seat = getSingleFormValue(formData, "seat");
  const token = getSingleFormValue(formData, "token");

  return parseCaptainInviteRequest(seat, token);
}

export function getJoinErrorMessage(code: JoinLobbyErrorCode) {
  const messages: Record<JoinLobbyErrorCode, string> = {
    ALREADY_ASSIGNED_CAPTAIN_ROLE:
      "You are already assigned to the other captain seat.",
    AUTH_REQUIRED: "An active session is required to join a lobby.",
    CAPTAIN_INVITE_ALREADY_CLAIMED:
      "This captain invite has already been claimed.",
    CAPTAIN_SLOT_OCCUPIED: "This captain slot is already occupied.",
    INVALID_CAPTAIN_TOKEN: "This captain invite is invalid.",
    INVALID_PASSWORD: "Incorrect lobby password.",
    JOIN_FAILED: "Unable to join the lobby. Please try again.",
    LOBBY_CLOSED: "This lobby is closed.",
    LOBBY_NOT_FOUND: "Lobby not found.",
  };

  return messages[code];
}
