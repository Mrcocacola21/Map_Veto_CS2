export type JoinLobbyErrorCode =
  | "ALREADY_ASSIGNED_CAPTAIN_ROLE"
  | "AUTH_REQUIRED"
  | "CAPTAIN_INVITE_ALREADY_CLAIMED"
  | "CAPTAIN_SLOT_OCCUPIED"
  | "INVALID_CAPTAIN_TOKEN"
  | "INVALID_PASSWORD"
  | "JOIN_FAILED"
  | "LOBBY_CLOSED"
  | "LOBBY_NOT_FOUND";

export type JoinLobbyActionState = {
  code?: JoinLobbyErrorCode;
  fieldErrors?: {
    password?: string[];
  };
  message: string | null;
  status: "error" | "idle";
};

export const initialJoinLobbyState: JoinLobbyActionState = {
  message: null,
  status: "idle",
};
