import { describe, expect, it } from "vitest";

import { deriveVetoState, validateVetoAction } from "./engine";
import { VetoError } from "./errors";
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

const bo3Actions: VetoAction[] = [
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_A",
    mapKey: "anubis",
    sequence: 1,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_B",
    mapKey: "dust2",
    sequence: 2,
    side: null,
  },
  {
    actionType: "PICK",
    actorRole: "CAPTAIN_A",
    mapKey: "mirage",
    sequence: 3,
    side: null,
  },
  {
    actionType: "SIDE",
    actorRole: "CAPTAIN_B",
    mapKey: "mirage",
    sequence: 4,
    side: "CT",
  },
  {
    actionType: "PICK",
    actorRole: "CAPTAIN_B",
    mapKey: "nuke",
    sequence: 5,
    side: null,
  },
  {
    actionType: "SIDE",
    actorRole: "CAPTAIN_A",
    mapKey: "nuke",
    sequence: 6,
    side: "T",
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_A",
    mapKey: "cache",
    sequence: 7,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_B",
    mapKey: "inferno",
    sequence: 8,
    side: null,
  },
];

const bo1Actions: VetoAction[] = [
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_A",
    mapKey: "anubis",
    sequence: 1,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_B",
    mapKey: "dust2",
    sequence: 2,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_A",
    mapKey: "mirage",
    sequence: 3,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_B",
    mapKey: "nuke",
    sequence: 4,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_A",
    mapKey: "cache",
    sequence: 5,
    side: null,
  },
  {
    actionType: "BAN",
    actorRole: "CAPTAIN_B",
    mapKey: "inferno",
    sequence: 6,
    side: null,
  },
  {
    actionType: "SIDE",
    actorRole: "CAPTAIN_A",
    mapKey: "ancient",
    sequence: 7,
    side: "CT",
  },
];

function expectError(code: VetoError["code"], callback: () => void) {
  expect(callback).toThrowError(
    expect.objectContaining({ code, name: "VetoError" }),
  );
}

describe("deriveVetoState — BO3", () => {
  it("walks all eight steps", () => {
    const expectations = [
      ["A_BAN_1", "CAPTAIN_A", "BAN", null],
      ["B_BAN_1", "CAPTAIN_B", "BAN", null],
      ["A_PICK", "CAPTAIN_A", "PICK", null],
      ["B_SIDE_1", "CAPTAIN_B", "SIDE", "mirage"],
      ["B_PICK", "CAPTAIN_B", "PICK", null],
      ["A_SIDE_2", "CAPTAIN_A", "SIDE", "nuke"],
      ["A_BAN_2", "CAPTAIN_A", "BAN", null],
      ["B_BAN_2", "CAPTAIN_B", "BAN", null],
      ["COMPLETED", null, null, null],
    ] as const;

    expectations.forEach(([step, actor, actionType, sideTarget], count) => {
      const state = deriveVetoState({
        actions: bo3Actions.slice(0, count),
        format: "BO3",
        mapPool,
      });

      expect(state.currentStep).toBe(step);
      expect(state.currentActor).toBe(actor);
      expect(state.expectedAction).toBe(actionType);
      expect(state.sideTargetMap).toBe(sideTarget);
    });
  });

  it("builds the series with picks, sides and a knife decider", () => {
    const state = deriveVetoState({
      actions: bo3Actions,
      format: "BO3",
      mapPool,
    });

    expect(state.isComplete).toBe(true);
    expect(state.decider).toBe("ancient");
    expect(state.bannedMaps).toEqual(["anubis", "dust2", "cache", "inferno"]);
    expect(state.series).toEqual([
      {
        mapKey: "mirage",
        pickedBy: "CAPTAIN_A",
        side: "CT",
        sideChosenBy: "CAPTAIN_B",
      },
      {
        mapKey: "nuke",
        pickedBy: "CAPTAIN_B",
        side: "T",
        sideChosenBy: "CAPTAIN_A",
      },
      { mapKey: "ancient", pickedBy: null, side: null, sideChosenBy: null },
    ]);
  });

  it("does not mutate inputs and is deterministic", () => {
    const actions = [...bo3Actions.slice(0, 3)].reverse();
    const original = [...actions];

    const first = deriveVetoState({ actions, format: "BO3", mapPool });
    const second = deriveVetoState({ actions, format: "BO3", mapPool });

    expect(first).toEqual(second);
    expect(actions).toEqual(original);
  });
});

describe("deriveVetoState — BO1", () => {
  it("reveals the decider after six bans and asks A for a side", () => {
    const state = deriveVetoState({
      actions: bo1Actions.slice(0, 6),
      format: "BO1",
      mapPool,
    });

    expect(state.currentStep).toBe("A_SIDE_DECIDER");
    expect(state.currentActor).toBe("CAPTAIN_A");
    expect(state.decider).toBe("ancient");
    expect(state.sideTargetMap).toBe("ancient");
    expect(state.isComplete).toBe(false);
  });

  it("completes with a single map and its starting side", () => {
    const state = deriveVetoState({
      actions: bo1Actions,
      format: "BO1",
      mapPool,
    });

    expect(state.isComplete).toBe(true);
    expect(state.series).toEqual([
      {
        mapKey: "ancient",
        pickedBy: null,
        side: "CT",
        sideChosenBy: "CAPTAIN_A",
      },
    ]);
  });

  it("alternates bans between captains", () => {
    const state = deriveVetoState({
      actions: bo1Actions.slice(0, 2),
      format: "BO1",
      mapPool,
    });

    expect(state.currentStep).toBe("A_BAN_2");
    expect(state.expectedAction).toBe("BAN");
  });
});

describe("deriveVetoState — invalid input", () => {
  it("rejects invalid pools and formats", () => {
    expectError("INVALID_MAP_POOL", () =>
      deriveVetoState({
        actions: [],
        format: "BO3",
        mapPool: mapPool.slice(0, 6),
      }),
    );
    expectError("INVALID_MAP_POOL", () =>
      deriveVetoState({
        actions: [],
        format: "BO1",
        mapPool: [...mapPool.slice(0, 6), "ancient"],
      }),
    );
    expectError("INVALID_FORMAT", () =>
      deriveVetoState({
        actions: [],
        format: "BO5" as unknown as "BO3",
        mapPool,
      }),
    );
  });

  it("rejects malformed persisted histories", () => {
    const invalid: VetoAction[][] = [
      [{ ...bo3Actions[0], actorRole: "CAPTAIN_B" }],
      [{ ...bo3Actions[0], actionType: "PICK" }],
      [bo3Actions[0], { ...bo3Actions[1], mapKey: "anubis" }],
      [{ ...bo3Actions[0], sequence: 2 }],
      [{ ...bo3Actions[0], side: "CT" }],
      [...bo3Actions.slice(0, 3), { ...bo3Actions[3], mapKey: "ancient" }],
      [...bo3Actions.slice(0, 3), { ...bo3Actions[3], side: null }],
      [...bo3Actions, { ...bo3Actions[0], sequence: 9 }],
    ];

    invalid.forEach((actions) => {
      expectError("INVALID_HISTORY", () =>
        deriveVetoState({ actions, format: "BO3", mapPool }),
      );
    });
  });
});

describe("validateVetoAction", () => {
  it("assigns the canonical sequence number", () => {
    const result = validateVetoAction({
      actions: bo3Actions.slice(0, 2),
      format: "BO3",
      mapPool,
      proposedAction: {
        actionType: "PICK",
        actorRole: "CAPTAIN_A",
        mapKey: "mirage",
        side: null,
      },
    });

    expect(result).toMatchObject({
      action: { sequence: 3 },
      nextState: { currentStep: "B_SIDE_1", sideTargetMap: "mirage" },
      valid: true,
    });
  });

  it("rejects wrong actors, actions and maps", () => {
    const base = { actions: [], format: "BO3" as const, mapPool };

    expect(
      validateVetoAction({
        ...base,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_B",
          mapKey: "ancient",
          side: null,
        },
      }),
    ).toEqual({ error: "WRONG_ACTOR", valid: false });

    expect(
      validateVetoAction({
        ...base,
        proposedAction: {
          actionType: "PICK",
          actorRole: "CAPTAIN_A",
          mapKey: "ancient",
          side: null,
        },
      }),
    ).toEqual({ error: "WRONG_ACTION", valid: false });

    expect(
      validateVetoAction({
        ...base,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_A",
          mapKey: "overpass",
          side: null,
        },
      }),
    ).toEqual({ error: "MAP_NOT_IN_POOL", valid: false });

    expect(
      validateVetoAction({
        actions: [bo3Actions[0]],
        format: "BO3",
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_B",
          mapKey: "anubis",
          side: null,
        },
      }),
    ).toEqual({ error: "MAP_NOT_AVAILABLE", valid: false });
  });

  it("validates side choices", () => {
    const actions = bo3Actions.slice(0, 3);

    expect(
      validateVetoAction({
        actions,
        format: "BO3",
        mapPool,
        proposedAction: {
          actionType: "SIDE",
          actorRole: "CAPTAIN_B",
          mapKey: "nuke",
          side: "CT",
        },
      }),
    ).toEqual({ error: "MAP_NOT_AVAILABLE", valid: false });

    expect(
      validateVetoAction({
        actions,
        format: "BO3",
        mapPool,
        proposedAction: {
          actionType: "SIDE",
          actorRole: "CAPTAIN_B",
          mapKey: "mirage",
          side: "X" as unknown as "CT",
        },
      }),
    ).toEqual({ error: "INVALID_SIDE", valid: false });

    expect(
      validateVetoAction({
        actions,
        format: "BO3",
        mapPool,
        proposedAction: {
          actionType: "SIDE",
          actorRole: "CAPTAIN_B",
          mapKey: "mirage",
          side: "T",
        },
      }),
    ).toMatchObject({ nextState: { currentStep: "B_PICK" }, valid: true });

    expect(
      validateVetoAction({
        actions: [],
        format: "BO3",
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_A",
          mapKey: "ancient",
          side: "CT",
        },
      }),
    ).toEqual({ error: "INVALID_SIDE", valid: false });
  });

  it("rejects actions after completion", () => {
    expect(
      validateVetoAction({
        actions: bo1Actions,
        format: "BO1",
        mapPool,
        proposedAction: {
          actionType: "BAN",
          actorRole: "CAPTAIN_A",
          mapKey: "ancient",
          side: null,
        },
      }),
    ).toEqual({ error: "VETO_ALREADY_COMPLETED", valid: false });
  });
});
