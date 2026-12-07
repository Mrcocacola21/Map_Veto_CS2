import { VetoError } from "./errors";
import { COMPLETED_STEP, getVetoSequence, isMatchFormat } from "./sequences";
import type {
  MatchFormat,
  ProposedVetoAction,
  SeriesMap,
  VetoAction,
  VetoActionValidationResult,
  VetoState,
  VetoStepDefinition,
} from "./types";

export const MAP_POOL_SIZE = 7;

type DeriveVetoStateInput = {
  actions: readonly VetoAction[];
  format: MatchFormat;
  mapPool: readonly string[];
};

type ValidateVetoActionInput = DeriveVetoStateInput & {
  proposedAction: ProposedVetoAction;
};

function assertValidMapPool(mapPool: readonly string[]) {
  const hasInvalidMap = mapPool.some(
    (mapKey) =>
      typeof mapKey !== "string" ||
      mapKey.length === 0 ||
      mapKey !== mapKey.trim(),
  );

  if (
    mapPool.length !== MAP_POOL_SIZE ||
    hasInvalidMap ||
    new Set(mapPool).size !== MAP_POOL_SIZE
  ) {
    throw new VetoError("INVALID_MAP_POOL");
  }
}

function invalidHistory(): never {
  throw new VetoError("INVALID_HISTORY");
}

function getOrderedActions(
  actions: readonly VetoAction[],
  sequence: readonly VetoStepDefinition[],
) {
  if (actions.length > sequence.length) {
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

function hasRemainingMapSteps(
  sequence: readonly VetoStepDefinition[],
  fromIndex: number,
) {
  return sequence
    .slice(fromIndex)
    .some((step) => step.actionType === "BAN" || step.actionType === "PICK");
}

export function deriveVetoState({
  actions,
  format,
  mapPool,
}: DeriveVetoStateInput): VetoState {
  if (!isMatchFormat(format)) {
    throw new VetoError("INVALID_FORMAT");
  }

  assertValidMapPool(mapPool);

  const sequence = getVetoSequence(format);
  const orderedActions = getOrderedActions(actions, sequence);
  const usedMapKeys = new Set<string>();
  const bannedMaps: string[] = [];
  const pickedMaps: string[] = [];
  const series: SeriesMap[] = [];
  let decider: string | null = null;

  function refreshDecider(nextIndex: number) {
    if (decider || hasRemainingMapSteps(sequence, nextIndex)) {
      return;
    }

    const remaining = mapPool.filter((mapKey) => !usedMapKeys.has(mapKey));

    if (remaining.length !== 1) {
      invalidHistory();
    }

    decider = remaining[0];
    series.push({
      mapKey: decider,
      pickedBy: null,
      side: null,
      sideChosenBy: null,
    });
  }

  function sideTargetFor(step: VetoStepDefinition) {
    if (step.sideTarget === "DECIDER") {
      return decider;
    }

    return pickedMaps.at(-1) ?? null;
  }

  refreshDecider(0);

  for (const [index, action] of orderedActions.entries()) {
    const expectedStep = sequence[index];

    if (
      action.actorRole !== expectedStep.actorRole ||
      action.actionType !== expectedStep.actionType ||
      typeof action.mapKey !== "string"
    ) {
      invalidHistory();
    }

    if (action.actionType === "SIDE") {
      const target = sideTargetFor(expectedStep);
      const entry = series.find((map) => map.mapKey === target);

      if (
        !target ||
        !entry ||
        action.mapKey !== target ||
        (action.side !== "CT" && action.side !== "T")
      ) {
        invalidHistory();
      }

      entry.side = action.side;
      entry.sideChosenBy = action.actorRole;
    } else {
      if (
        action.side !== null ||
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
        series.push({
          mapKey: action.mapKey,
          pickedBy: action.actorRole,
          side: null,
          sideChosenBy: null,
        });
      }
    }

    refreshDecider(index + 1);
  }

  const isComplete = orderedActions.length === sequence.length;
  const nextStep = isComplete ? null : sequence[orderedActions.length];

  return {
    availableMaps: mapPool.filter((mapKey) => !usedMapKeys.has(mapKey)),
    bannedMaps,
    currentActor: nextStep?.actorRole ?? null,
    currentStep: nextStep?.step ?? COMPLETED_STEP,
    decider,
    expectedAction: nextStep?.actionType ?? null,
    format,
    isComplete,
    pickedMaps,
    series,
    sideTargetMap:
      nextStep?.actionType === "SIDE" ? sideTargetFor(nextStep) : null,
  };
}

export function validateVetoAction({
  actions,
  format,
  mapPool,
  proposedAction,
}: ValidateVetoActionInput): VetoActionValidationResult {
  let state: VetoState;

  try {
    state = deriveVetoState({ actions, format, mapPool });
  } catch (error) {
    if (error instanceof VetoError) {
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

  if (proposedAction.actionType === "SIDE") {
    if (proposedAction.side !== "CT" && proposedAction.side !== "T") {
      return { error: "INVALID_SIDE", valid: false };
    }

    if (proposedAction.mapKey !== state.sideTargetMap) {
      return { error: "MAP_NOT_AVAILABLE", valid: false };
    }
  } else {
    if (proposedAction.side !== null) {
      return { error: "INVALID_SIDE", valid: false };
    }

    if (!state.availableMaps.includes(proposedAction.mapKey)) {
      return { error: "MAP_NOT_AVAILABLE", valid: false };
    }
  }

  const action: VetoAction = {
    ...proposedAction,
    sequence: actions.length + 1,
  };
  const nextState = deriveVetoState({
    actions: [...actions, action],
    format,
    mapPool,
  });

  return { action, nextState, valid: true };
}
