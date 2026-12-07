import { Bo3VetoError } from "./errors";
import type {
  Bo3ActionValidationResult,
  Bo3VetoState,
  Bo3VetoStep,
  CaptainRole,
  ProposedVetoAction,
  VetoAction,
  VetoActionType,
} from "./types";

export const BO3_VETO_SEQUENCE = [
  { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_1" },
  { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_1" },
  { actionType: "PICK", actorRole: "CAPTAIN_A", step: "A_PICK" },
  { actionType: "PICK", actorRole: "CAPTAIN_B", step: "B_PICK" },
  { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_2" },
  { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_2" },
] as const satisfies ReadonlyArray<{
  actionType: VetoActionType;
  actorRole: CaptainRole;
  step: Exclude<Bo3VetoStep, "COMPLETED">;
}>;

type DeriveBo3VetoStateInput = {
  actions: readonly VetoAction[];
  mapPool: readonly string[];
};

type ValidateBo3ActionInput = DeriveBo3VetoStateInput & {
  proposedAction: ProposedVetoAction;
};

function assertValidMapPool(mapPool: readonly string[]) {
  const hasInvalidMap = mapPool.some(
    (mapKey) =>
      typeof mapKey !== "string" ||
      mapKey.length === 0 ||
      mapKey !== mapKey.trim(),
  );

  if (mapPool.length !== 7 || hasInvalidMap || new Set(mapPool).size !== 7) {
    throw new Bo3VetoError("INVALID_MAP_POOL");
  }
}

function invalidHistory(): never {
  throw new Bo3VetoError("INVALID_HISTORY");
}

function getOrderedActions(actions: readonly VetoAction[]) {
  if (actions.length > BO3_VETO_SEQUENCE.length) {
    invalidHistory();
  }

  const orderedActions = [...actions].sort(
    (left, right) => left.sequence - right.sequence,
  );

  for (const [index, action] of orderedActions.entries()) {
    if (!Number.isInteger(action.sequence) || action.sequence !== index + 1) {
      invalidHistory();
    }
  }

  return orderedActions;
}

export function deriveBo3VetoState({
  actions,
  mapPool,
}: DeriveBo3VetoStateInput): Bo3VetoState {
  assertValidMapPool(mapPool);

  const orderedActions = getOrderedActions(actions);
  const usedMapKeys = new Set<string>();
  const bannedMaps: string[] = [];
  const pickedMaps: string[] = [];

  for (const [index, action] of orderedActions.entries()) {
    const expectedStep = BO3_VETO_SEQUENCE[index];

    if (
      action.actorRole !== expectedStep.actorRole ||
      action.actionType !== expectedStep.actionType ||
      typeof action.mapKey !== "string" ||
      !mapPool.includes(action.mapKey) ||
      usedMapKeys.has(action.mapKey)
    ) {
      invalidHistory();
    }

    usedMapKeys.add(action.mapKey);

    if (action.actionType === "BAN") {
      bannedMaps.push(action.mapKey);
    } else {
      pickedMaps.push(action.mapKey);
    }
  }

  const availableMaps = mapPool.filter((mapKey) => !usedMapKeys.has(mapKey));
  const isComplete = orderedActions.length === BO3_VETO_SEQUENCE.length;

  if (isComplete && availableMaps.length !== 1) {
    invalidHistory();
  }

  const nextStep = isComplete ? null : BO3_VETO_SEQUENCE[orderedActions.length];

  return {
    availableMaps,
    bannedMaps,
    currentActor: nextStep?.actorRole ?? null,
    currentStep: nextStep?.step ?? "COMPLETED",
    decider: isComplete ? availableMaps[0] : null,
    expectedAction: nextStep?.actionType ?? null,
    isComplete,
    map1: pickedMaps[0] ?? null,
    map2: pickedMaps[1] ?? null,
    pickedMaps,
    usedMaps: orderedActions.map((action) => action.mapKey),
  };
}

export function validateBo3Action({
  actions,
  mapPool,
  proposedAction,
}: ValidateBo3ActionInput): Bo3ActionValidationResult {
  let state: Bo3VetoState;

  try {
    state = deriveBo3VetoState({ actions, mapPool });
  } catch (error) {
    if (error instanceof Bo3VetoError) {
      return { error: error.code, valid: false };
    }

    throw error;
  }

  if (state.isComplete) {
    return { error: "VETO_ALREADY_COMPLETED", valid: false };
  }

  if (proposedAction.actorRole !== state.currentActor) {
    return { error: "WRONG_ACTOR", valid: false };
  }

  if (proposedAction.actionType !== state.expectedAction) {
    return { error: "WRONG_ACTION", valid: false };
  }

  if (!mapPool.includes(proposedAction.mapKey)) {
    return { error: "MAP_NOT_IN_POOL", valid: false };
  }

  if (!state.availableMaps.includes(proposedAction.mapKey)) {
    return { error: "MAP_NOT_AVAILABLE", valid: false };
  }

  const action: VetoAction = {
    ...proposedAction,
    sequence: actions.length + 1,
  };
  const nextState = deriveBo3VetoState({
    actions: [...actions, action],
    mapPool,
  });

  return { action, nextState, valid: true };
}
