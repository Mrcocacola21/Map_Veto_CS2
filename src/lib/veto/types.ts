export type MatchFormat = "BO1" | "BO3";

export type CaptainRole = "CAPTAIN_A" | "CAPTAIN_B";

export type VetoActionType = "BAN" | "PICK" | "SIDE";

export type Side = "CT" | "T";

/** Which map a SIDE step chooses the starting side for. */
export type SideTarget = "LAST_PICK" | "DECIDER";

export type VetoStepDefinition = {
  actionType: VetoActionType;
  actorRole: CaptainRole;
  sideTarget?: SideTarget;
  step: string;
};

export type VetoAction = {
  actionType: VetoActionType;
  actorRole: CaptainRole;
  mapKey: string;
  sequence: number;
  /** Starting side of the actor's team; only set for SIDE actions. */
  side: Side | null;
};

export type ProposedVetoAction = Omit<VetoAction, "sequence">;

export type SeriesMap = {
  mapKey: string;
  /** Captain who picked the map, or null for the decider. */
  pickedBy: CaptainRole | null;
  /** Captain who chose the starting side, or null while undecided / knife. */
  sideChosenBy: CaptainRole | null;
  /** Starting side of the team that chose it. */
  side: Side | null;
};

export type VetoState = {
  availableMaps: string[];
  bannedMaps: string[];
  currentActor: CaptainRole | null;
  currentStep: string;
  /** The last map remaining after every ban and pick. */
  decider: string | null;
  expectedAction: VetoActionType | null;
  format: MatchFormat;
  isComplete: boolean;
  pickedMaps: string[];
  /** Maps of the series in play order, as far as they are known. */
  series: SeriesMap[];
  /** Map the current SIDE step applies to. */
  sideTargetMap: string | null;
};

export type VetoErrorCode =
  | "INVALID_FORMAT"
  | "INVALID_HISTORY"
  | "INVALID_MAP_POOL"
  | "INVALID_SIDE"
  | "MAP_NOT_AVAILABLE"
  | "MAP_NOT_IN_POOL"
  | "VETO_ALREADY_COMPLETED"
  | "WRONG_ACTION"
  | "WRONG_ACTOR";

export type VetoActionValidationResult =
  | {
      action: VetoAction;
      nextState: VetoState;
      valid: true;
    }
  | {
      error: VetoErrorCode;
      valid: false;
    };
