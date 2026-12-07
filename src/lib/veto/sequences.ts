import type { MatchFormat, VetoStepDefinition } from "./types";

export const MATCH_FORMATS = [
  "BO1",
  "BO3",
] as const satisfies readonly MatchFormat[];

export const COMPLETED_STEP = "COMPLETED";

/**
 * Veto orders. Keep in sync with private.veto_sequence() in the database.
 *
 * BO3 follows the Valve Major order: ban, ban, pick, pick, ban, ban; the
 * opponent of each picker chooses the starting side, the decider side is
 * settled by a knife round.
 *
 * BO1 alternates six bans; the team that did not ban last (A) chooses the
 * starting side on the remaining map.
 */
export const VETO_SEQUENCES = {
  BO1: [
    { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_1" },
    { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_1" },
    { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_2" },
    { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_2" },
    { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_3" },
    { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_3" },
    {
      actionType: "SIDE",
      actorRole: "CAPTAIN_A",
      sideTarget: "DECIDER",
      step: "A_SIDE_DECIDER",
    },
  ],
  BO3: [
    { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_1" },
    { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_1" },
    { actionType: "PICK", actorRole: "CAPTAIN_A", step: "A_PICK" },
    {
      actionType: "SIDE",
      actorRole: "CAPTAIN_B",
      sideTarget: "LAST_PICK",
      step: "B_SIDE_1",
    },
    { actionType: "PICK", actorRole: "CAPTAIN_B", step: "B_PICK" },
    {
      actionType: "SIDE",
      actorRole: "CAPTAIN_A",
      sideTarget: "LAST_PICK",
      step: "A_SIDE_2",
    },
    { actionType: "BAN", actorRole: "CAPTAIN_A", step: "A_BAN_2" },
    { actionType: "BAN", actorRole: "CAPTAIN_B", step: "B_BAN_2" },
  ],
} as const satisfies Record<MatchFormat, readonly VetoStepDefinition[]>;

export function isMatchFormat(value: unknown): value is MatchFormat {
  return value === "BO1" || value === "BO3";
}

export function getVetoSequence(
  format: MatchFormat,
): readonly VetoStepDefinition[] {
  return VETO_SEQUENCES[format];
}
