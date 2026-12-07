export type PerformVetoActionInput = {
  actionType: "BAN" | "PICK";
  expectedVersion: number;
  lobbyCode: string;
  mapKey: string;
};

export type VetoActionErrorCode =
  | "AUTH_REQUIRED"
  | "CAPTAIN_REQUIRED"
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
