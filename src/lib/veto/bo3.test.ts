import { describe, expect, it } from "vitest";

import { deriveBo3VetoState, validateBo3Action } from "./bo3";
import { Bo3VetoError } from "./errors";
import type { VetoAction } from "./types";

const mapPool = [
  "ancient",
  "anubis",
  "cache",
  "dust2",
  "inferno",
  "mirage",
  "nuke",
] as const;

const completeActions: VetoAction[] = [
  { actionType: "BAN", actorRole: "CAPTAIN_A", mapKey: "anubis", sequence: 1 },
  { actionType: "BAN", actorRole: "CAPTAIN_B", mapKey: "dust2", sequence: 2 },
  { actionType: "PICK", actorRole: "CAPTAIN_A", mapKey: "mirage", sequence: 3 },
  { actionType: "PICK", actorRole: "CAPTAIN_B", mapKey: "nuke", sequence: 4 },
  { actionType: "BAN", actorRole: "CAPTAIN_A", mapKey: "cache", sequence: 5 },
  { actionType: "BAN", actorRole: "CAPTAIN_B", mapKey: "inferno", sequence: 6 },
];

function expectError(code: Bo3VetoError["code"], callback: () => void) {
  expect(callback).toThrowError(
    expect.objectContaining({ code, name: "Bo3VetoError" }),
  );
}

describe("deriveBo3VetoState", () => {
  it("derives all six canonical steps and availability counts", () => {
    const expectations = [
      ["A_BAN_1", "CAPTAIN_A", "BAN", 7],
      ["B_BAN_1", "CAPTAIN_B", "BAN", 6],
      ["A_PICK", "CAPTAIN_A", "PICK", 5],
      ["B_PICK", "CAPTAIN_B", "PICK", 4],
      ["A_BAN_2", "CAPTAIN_A", "BAN", 3],
      ["B_BAN_2", "CAPTAIN_B", "BAN", 2],
      ["COMPLETED", null, null, 1],
    ] as const;

    expectations.forEach(
      ([step, actor, actionType, availableCount], actionCount) => {
        const state = deriveBo3VetoState({
          actions: completeActions.slice(0, actionCount),
          mapPool,
        });

        expect(state.currentStep).toBe(step);
        expect(state.currentActor).toBe(actor);
        expect(state.expectedAction).toBe(actionType);
        expect(state.availableMaps).toHaveLength(availableCount);
      },
    );
  });

  it("derives picked maps, banned maps, used maps, and decider", () => {
    const state = deriveBo3VetoState({ actions: completeActions, mapPool });

    expect(state.bannedMaps).toEqual(["anubis", "dust2", "cache", "inferno"]);
    expect(state.pickedMaps).toEqual(["mirage", "nuke"]);
    expect(state.usedMaps).toEqual([
      "anubis",
      "dust2",
      "mirage",
      "nuke",
      "cache",
      "inferno",
    ]);
    expect(state.map1).toBe("mirage");
    expect(state.map2).toBe("nuke");
    expect(state.decider).toBe("ancient");
    expect(state.isComplete).toBe(true);
  });

  it("does not mutate input arrays and is deterministic", () => {
    const actions = [...completeActions.slice(0, 2)].reverse();
    const originalActions = [...actions];
    const originalPool = [...mapPool];

    const firstState = deriveBo3VetoState({ actions, mapPool });
    const secondState = deriveBo3VetoState({ actions, mapPool });

    expect(firstState).toEqual(secondState);
    expect(actions).toEqual(originalActions);
    expect(mapPool).toEqual(originalPool);
  });

  it("rejects invalid pools", () => {
    expectError("INVALID_MAP_POOL", () =>
      deriveBo3VetoState({ actions: [], mapPool: mapPool.slice(0, 6) }),
    );
    expectError("INVALID_MAP_POOL", () =>
      deriveBo3VetoState({ actions: [], mapPool: [...mapPool, "overpass"] }),
    );
    expectError("INVALID_MAP_POOL", () =>
      deriveBo3VetoState({
        actions: [],
        mapPool: [...mapPool.slice(0, 6), "ancient"],
      }),
    );
    expectError("INVALID_MAP_POOL", () =>
      deriveBo3VetoState({
        actions: [],
        mapPool: [...mapPool.slice(0, 6), ""],
      }),
    );
  });

  it("rejects malformed persisted histories", () => {
    const invalidHistories: VetoAction[][] = [
      [{ ...completeActions[0], actorRole: "CAPTAIN_B" }],
      [{ ...completeActions[0], actionType: "PICK" }],
      [completeActions[0], { ...completeActions[1], mapKey: "anubis" }],
      [{ ...completeActions[0], sequence: 2 }],
      [completeActions[0], { ...completeActions[1], sequence: 1 }],
      [...completeActions, { ...completeActions[0], sequence: 7 }],
      [
        {
          ...completeActions[0],
          actorRole: "OBSERVER" as unknown as "CAPTAIN_A",
        },
      ],
    ];

    invalidHistories.forEach((actions) => {
      expectError("INVALID_HISTORY", () =>
        deriveBo3VetoState({ actions, mapPool }),
      );
    });
  });
});

describe("validateBo3Action", () => {
  it("derives the canonical sequence instead of trusting a client sequence", () => {
    const result = validateBo3Action({
      actions: completeActions.slice(0, 2),
      mapPool,
      proposedAction: {
        actionType: "PICK",
        actorRole: "CAPTAIN_A",
        mapKey: "mirage",
      },
    });

    expect(result).toMatchObject({
      action: { sequence: 3 },
      nextState: { currentStep: "B_PICK", map1: "mirage" },
      valid: true,
    });
  });

  it("rejects wrong actors, action types, unavailable maps, and unknown maps", () => {
    const initialInput = { actions: [], mapPool };

    expect(
      validateBo3Action({
        ...initialInput,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_B",
          mapKey: "ancient",
        },
      }),
    ).toEqual({ error: "WRONG_ACTOR", valid: false });

    expect(
      validateBo3Action({
        ...initialInput,
        proposedAction: {
          actionType: "PICK",
          actorRole: "CAPTAIN_A",
          mapKey: "ancient",
        },
      }),
    ).toEqual({ error: "WRONG_ACTION", valid: false });

    expect(
      validateBo3Action({
        actions: [completeActions[0]],
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_B",
          mapKey: "anubis",
        },
      }),
    ).toEqual({ error: "MAP_NOT_AVAILABLE", valid: false });

    expect(
      validateBo3Action({
        ...initialInput,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_A",
          mapKey: "overpass",
        },
      }),
    ).toEqual({ error: "MAP_NOT_IN_POOL", valid: false });
  });

  it("rejects malformed runtime observer actions and completed vetoes", () => {
    expect(
      validateBo3Action({
        actions: [],
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "OBSERVER" as unknown as "CAPTAIN_A",
          mapKey: "ancient",
        },
      }),
    ).toEqual({ error: "WRONG_ACTOR", valid: false });

    expect(
      validateBo3Action({
        actions: completeActions,
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_A",
          mapKey: "ancient",
        },
      }),
    ).toEqual({ error: "VETO_ALREADY_COMPLETED", valid: false });
  });

  it("returns typed errors for invalid pools and persisted histories", () => {
    expect(
      validateBo3Action({
        actions: [],
        mapPool: mapPool.slice(0, 6),
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_A",
          mapKey: "ancient",
        },
      }),
    ).toEqual({ error: "INVALID_MAP_POOL", valid: false });

    expect(
      validateBo3Action({
        actions: [{ ...completeActions[0], actorRole: "CAPTAIN_B" }],
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_B",
          mapKey: "dust2",
        },
      }),
    ).toEqual({ error: "INVALID_HISTORY", valid: false });
  });
});
