import type { Side, VetoActionType } from "./types";

export type PerformVetoActionInput = {
  actionType: VetoActionType;
  expectedVersion: number;
  lobbyCode: string;
  mapKey: string;
  side: Side | null;
};

export type VetoActionErrorCode =
  | "AUTH_REQUIRED"
  | "CAPTAIN_REQUIRED"
  | "INVALID_SIDE"
  | "LOBBY_CLOSED"
  | "LOBBY_NOT_FOUND"
  | "MAP_NOT_AVAILABLE"
  | "MAP_NOT_IN_POOL"
  | "NOT_LOBBY_MEMBER"
  | "NOT_YOUR_TURN"
  | "VERSION_CONFLICT"
  | "VETO_ACTION_FAILED"
  | "VETO_ALREADY_COMPLETED"
  | "VETO_NOT_STARTED"
  | "VETO_STATE_INCONSISTENT"
  | "WRONG_ACTION";

export type PerformVetoActionResult =
  | {
      status: "error";
      code: VetoActionErrorCode;
      message: string;
    }
  | {
      status: "success";
      currentStep: string;
      version: number;
    };

export type CloseLobbyErrorCode =
  | "AUTH_REQUIRED"
  | "CLOSE_FAILED"
  | "LOBBY_CLOSED"
  | "LOBBY_NOT_FOUND"
  | "NOT_LOBBY_CREATOR";

export type CloseLobbyResult =
  | { code: CloseLobbyErrorCode; message: string; status: "error" }
  | { status: "success" };
