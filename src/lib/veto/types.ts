export type CaptainRole = "CAPTAIN_A" | "CAPTAIN_B";

export type VetoActionType = "BAN" | "PICK";

export type Bo3VetoStep =
  | "A_BAN_1"
  | "B_BAN_1"
  | "A_PICK"
  | "B_PICK"
  | "A_BAN_2"
  | "B_BAN_2"
  | "COMPLETED";

export type VetoAction = {
  actionType: VetoActionType;
  actorRole: CaptainRole;
  mapKey: string;
  sequence: number;
};

export type ProposedVetoAction = Omit<VetoAction, "sequence">;

export type Bo3VetoState = {
  availableMaps: string[];
  bannedMaps: string[];
  currentActor: CaptainRole | null;
  currentStep: Bo3VetoStep;
  decider: string | null;
  expectedAction: VetoActionType | null;
  isComplete: boolean;
  map1: string | null;
  map2: string | null;
  pickedMaps: string[];
  usedMaps: string[];
};

export type Bo3VetoErrorCode =
  | "INVALID_HISTORY"
  | "INVALID_MAP_POOL"
  | "MAP_NOT_AVAILABLE"
  | "MAP_NOT_IN_POOL"
  | "VETO_ALREADY_COMPLETED"
  | "WRONG_ACTION"
  | "WRONG_ACTOR";

export type Bo3ActionValidationResult =
  | {
      action: VetoAction;
      nextState: Bo3VetoState;
      valid: true;
    }
  | {
      error: Bo3VetoErrorCode;
      valid: false;
    };
