import type { VetoAction } from "./types";

export function toDomainVetoActions(value: unknown): VetoAction[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const actions: VetoAction[] = [];

  for (const action of value) {
    if (
      typeof action !== "object" ||
      action === null ||
      !("sequence" in action) ||
      !("actor_role" in action) ||
      !("action_type" in action) ||
      !("map_key" in action) ||
      !("side" in action) ||
      typeof action.sequence !== "number" ||
      (action.actor_role !== "CAPTAIN_A" &&
        action.actor_role !== "CAPTAIN_B") ||
      (action.action_type !== "BAN" &&
        action.action_type !== "PICK" &&
        action.action_type !== "SIDE") ||
      typeof action.map_key !== "string" ||
      (action.side !== null && action.side !== "CT" && action.side !== "T")
    ) {
      return null;
    }

    actions.push({
      actionType: action.action_type,
      actorRole: action.actor_role,
      mapKey: action.map_key,
      sequence: action.sequence,
      side: action.side,
    });
  }

  return actions;
}
