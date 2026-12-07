"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState, useTransition } from "react";

import { performVetoAction } from "@/app/veto/[code]/actions";
import { Button } from "@/components/ui/button";
import { ACTIVE_MAP_POOL } from "@/config/maps";
import { cn } from "@/lib/utils";
import {
  type LobbyConnectionStatus,
  useLobbyRealtime,
} from "@/components/veto/use-lobby-realtime";
import { BO3_VETO_SEQUENCE, deriveBo3VetoState } from "@/lib/veto/bo3";
import type { Bo3VetoState, CaptainRole, VetoAction } from "@/lib/veto/types";

export type VetoRoomRole = CaptainRole | "OBSERVER";

export type VetoRoomProps = {
  actions: VetoAction[];
  captains: { a: boolean; b: boolean };
  lobby: {
    code: string;
    id: string;
    format: string;
    mapPool: string[];
    matchName: string | null;
    status: string;
    teamAName: string;
    teamBName: string;
    version: number;
  };
  role: VetoRoomRole;
};

type MapOutcome =
  | { kind: "available" }
  | { kind: "ban" | "pick"; by: CaptainRole; sequence: number }
  | { kind: "decider" };

const MAP_LABELS = new Map<string, string>(
  ACTIVE_MAP_POOL.map(({ key, label }) => [key, label]),
);

function mapLabel(mapKey: string) {
  return MAP_LABELS.get(mapKey) ?? mapKey;
}

function teamName(role: CaptainRole, lobby: VetoRoomProps["lobby"]) {
  return role === "CAPTAIN_A" ? lobby.teamAName : lobby.teamBName;
}

function roleLabel(role: VetoRoomRole, lobby: VetoRoomProps["lobby"]) {
  return role === "OBSERVER"
    ? "Observer"
    : `Captain · ${teamName(role, lobby)}`;
}

const teamTone: Record<CaptainRole, string> = {
  CAPTAIN_A: "text-sky-400",
  CAPTAIN_B: "text-amber-400",
};

function safeDeriveState(actions: VetoAction[], mapPool: string[]) {
  try {
    return deriveBo3VetoState({ actions, mapPool });
  } catch {
    return null;
  }
}

function getMapOutcomes(actions: VetoAction[], state: Bo3VetoState) {
  const outcomes = new Map<string, MapOutcome>();

  for (const action of actions) {
    outcomes.set(action.mapKey, {
      by: action.actorRole,
      kind: action.actionType === "BAN" ? "ban" : "pick",
      sequence: action.sequence,
    });
  }

  if (state.decider) {
    outcomes.set(state.decider, { kind: "decider" });
  }

  return outcomes;
}

function ConnectionBadge({ status }: { status: LobbyConnectionStatus }) {
  const label =
    status === "live"
      ? "Live"
      : status === "connecting"
        ? "Connecting…"
        : "Reconnecting…";

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      title={
        status === "live"
          ? "Updates arrive in real time."
          : "Real-time updates are unavailable; refreshing periodically."
      }
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          status === "live" ? "bg-emerald-400" : "animate-pulse bg-amber-400",
        )}
      />
      {label}
    </span>
  );
}

function StatusBanner({
  captains,
  lobby,
  role,
  state,
}: {
  captains: VetoRoomProps["captains"];
  lobby: VetoRoomProps["lobby"];
  role: VetoRoomRole;
  state: Bo3VetoState;
}) {
  if (lobby.status === "CLOSED") {
    return (
      <Banner tone="muted">
        This lobby is closed and available in read-only mode.
      </Banner>
    );
  }

  if (lobby.status === "WAITING") {
    return (
      <Banner tone="muted">
        <span className="font-medium text-foreground">
          Waiting for captains.
        </span>{" "}
        The veto starts automatically once both captains join.
        <span className="mt-3 flex flex-wrap gap-2">
          <SeatPill joined={captains.a} name={lobby.teamAName} />
          <SeatPill joined={captains.b} name={lobby.teamBName} />
        </span>
      </Banner>
    );
  }

  if (state.isComplete) {
    return <Banner tone="success">Veto complete. Good luck, have fun.</Banner>;
  }

  const actor = state.currentActor;

  if (!actor || !state.expectedAction) {
    return null;
  }

  const verb = state.expectedAction === "BAN" ? "ban" : "pick";

  if (role === actor) {
    return (
      <Banner tone="active">
        <span className="font-semibold">Your turn</span> — {verb} a map for{" "}
        {teamName(actor, lobby)}.
      </Banner>
    );
  }

  return (
    <Banner tone="muted">
      Waiting for{" "}
      <span className={cn("font-medium", teamTone[actor])}>
        {teamName(actor, lobby)}
      </span>{" "}
      to {verb} a map.
    </Banner>
  );
}

function Banner({
  children,
  tone,
}: {
  children: ReactNode;
  tone: "active" | "muted" | "success";
}) {
  return (
    <div
      aria-live="polite"
      className={cn(
        "rounded-lg border p-4 text-sm leading-6",
        tone === "active" && "border-primary/50 bg-primary/10 text-foreground",
        tone === "muted" && "border-border bg-card text-muted-foreground",
        tone === "success" &&
          "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      )}
      role="status"
    >
      {children}
    </div>
  );
}

function SeatPill({ joined, name }: { joined: boolean; name: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs",
        joined
          ? "border-emerald-500/40 text-emerald-300"
          : "border-border text-muted-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          joined ? "bg-emerald-400" : "bg-muted-foreground/50",
        )}
      />
      {name} · {joined ? "ready" : "not joined"}
    </span>
  );
}

function StepTracker({
  actions,
  lobby,
  state,
}: {
  actions: VetoAction[];
  lobby: VetoRoomProps["lobby"];
  state: Bo3VetoState;
}) {
  const started = lobby.status !== "WAITING";

  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-7">
      {BO3_VETO_SEQUENCE.map((step, index) => {
        const action = actions[index];
        const isCurrent = started && state.currentStep === step.step;

        return (
          <li
            className={cn(
              "rounded-md border px-3 py-2 text-xs",
              isCurrent
                ? "border-primary/60 bg-primary/10"
                : "border-border bg-card",
              !action && !isCurrent && "opacity-60",
            )}
            key={step.step}
          >
            <p className="font-mono tracking-wide text-muted-foreground uppercase">
              {index + 1}. {step.actionType}
            </p>
            <p className={cn("mt-0.5 truncate", teamTone[step.actorRole])}>
              {teamName(step.actorRole, lobby)}
            </p>
            <p className="mt-0.5 truncate font-medium text-foreground">
              {action ? mapLabel(action.mapKey) : isCurrent ? "…" : "—"}
            </p>
          </li>
        );
      })}
      <li
        className={cn(
          "col-span-2 rounded-md border px-3 py-2 text-xs sm:col-span-1",
          state.decider
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-border bg-card opacity-60",
        )}
      >
        <p className="font-mono tracking-wide text-muted-foreground uppercase">
          Decider
        </p>
        <p className="mt-0.5 text-muted-foreground">Leftover</p>
        <p className="mt-0.5 truncate font-medium text-foreground">
          {state.decider ? mapLabel(state.decider) : "—"}
        </p>
      </li>
    </ol>
  );
}

function MapCard({
  isSelectable,
  isSelected,
  lobby,
  mapKey,
  onSelect,
  outcome,
  pendingAction,
}: {
  isSelectable: boolean;
  isSelected: boolean;
  lobby: VetoRoomProps["lobby"];
  mapKey: string;
  onSelect: () => void;
  outcome: MapOutcome;
  pendingAction: "BAN" | "PICK" | null;
}) {
  const label = mapLabel(mapKey);

  let caption: ReactNode = "Available";

  if (outcome.kind === "ban" || outcome.kind === "pick") {
    caption = (
      <>
        {outcome.kind === "ban" ? "Banned" : "Picked"} by{" "}
        <span className={teamTone[outcome.by]}>
          {teamName(outcome.by, lobby)}
        </span>
      </>
    );
  } else if (outcome.kind === "decider") {
    caption = "Decider";
  } else if (isSelected && pendingAction) {
    caption = pendingAction === "BAN" ? "Selected to ban" : "Selected to pick";
  }

  return (
    <button
      aria-pressed={isSelectable ? isSelected : undefined}
      className={cn(
        "group relative flex min-h-24 flex-col justify-between rounded-lg border p-4 text-left transition-colors",
        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        outcome.kind === "available" && "border-border bg-card",
        outcome.kind === "ban" &&
          "border-destructive/30 bg-destructive/5 text-muted-foreground",
        outcome.kind === "pick" && "border-emerald-500/40 bg-emerald-500/10",
        outcome.kind === "decider" && "border-primary/50 bg-primary/10",
        isSelectable && "cursor-pointer hover:border-primary/60",
        isSelected &&
          (pendingAction === "BAN"
            ? "border-destructive bg-destructive/10"
            : "border-emerald-400 bg-emerald-500/15"),
        !isSelectable && "cursor-default",
      )}
      disabled={!isSelectable}
      onClick={onSelect}
      type="button"
    >
      <span
        className={cn(
          "text-lg font-semibold tracking-tight",
          outcome.kind === "ban" && "line-through decoration-destructive/70",
        )}
      >
        {label}
      </span>
      <span className="mt-3 font-mono text-xs tracking-wide text-muted-foreground uppercase">
        {caption}
      </span>
    </button>
  );
}

function MatchSummary({
  lobby,
  state,
}: {
  lobby: VetoRoomProps["lobby"];
  state: Bo3VetoState;
}) {
  const rows = [
    { label: "Map 1", map: state.map1, by: `${lobby.teamAName} pick` },
    { label: "Map 2", map: state.map2, by: `${lobby.teamBName} pick` },
    { label: "Map 3", map: state.decider, by: "Decider" },
  ];

  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
        Series
      </h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-3">
        {rows.map((row) => (
          <li key={row.label}>
            <p className="text-xs text-muted-foreground">{row.label}</p>
            <p className="mt-0.5 text-lg font-semibold">
              {row.map ? mapLabel(row.map) : "TBD"}
            </p>
            <p className="text-xs text-muted-foreground">{row.by}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function VetoRoom({ actions, captains, lobby, role }: VetoRoomProps) {
  const router = useRouter();
  const [selectedMap, setSelectedMap] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const state = useMemo(
    () => safeDeriveState(actions, lobby.mapPool),
    [actions, lobby.mapPool],
  );

  const isLive =
    lobby.status === "WAITING" || lobby.status === "VETO_IN_PROGRESS";
  const connectionStatus = useLobbyRealtime(lobby.id, isLive);

  // A new server version invalidates any local selection.
  const [seenVersion, setSeenVersion] = useState(lobby.version);
  if (seenVersion !== lobby.version) {
    setSeenVersion(lobby.version);
    setSelectedMap(null);
  }

  const title = lobby.matchName ?? `${lobby.teamAName} vs ${lobby.teamBName}`;

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4 border-l border-primary/40 pl-6">
      <div>
        <p className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
          Lobby {lobby.code} · {lobby.format}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-muted-foreground">
          <span className={teamTone.CAPTAIN_A}>{lobby.teamAName}</span> vs{" "}
          <span className={teamTone.CAPTAIN_B}>{lobby.teamBName}</span>
        </p>
      </div>
      <div className="flex flex-col items-end gap-2">
        <p className="rounded-md border border-border bg-card px-3 py-1.5 text-sm">
          {roleLabel(role, lobby)}
        </p>
        {connectionStatus ? (
          <ConnectionBadge status={connectionStatus} />
        ) : null}
      </div>
    </div>
  );

  if (!state) {
    return (
      <main className="flex flex-1 justify-center px-6 py-16 sm:py-20">
        <section className="w-full max-w-4xl space-y-6">
          {header}
          <Banner tone="muted">
            The veto state for this lobby is inconsistent. Please contact the
            match admin.
          </Banner>
        </section>
      </main>
    );
  }

  const outcomes = getMapOutcomes(actions, state);
  const isMyTurn =
    lobby.status === "VETO_IN_PROGRESS" &&
    role !== "OBSERVER" &&
    state.currentActor === role;
  const pendingAction = isMyTurn ? state.expectedAction : null;

  function confirmSelection() {
    if (!selectedMap || !pendingAction) {
      return;
    }

    const mapKey = selectedMap;
    setError(null);

    startTransition(async () => {
      const result = await performVetoAction({
        actionType: pendingAction,
        expectedVersion: lobby.version,
        lobbyCode: lobby.code,
        mapKey,
      });

      if (result.status === "error") {
        setError(result.message);

        if (result.code === "VERSION_CONFLICT") {
          setSelectedMap(null);
        }
      } else {
        setSelectedMap(null);
      }

      router.refresh();
    });
  }

  return (
    <main className="flex flex-1 justify-center px-6 py-16 sm:py-20">
      <section className="w-full max-w-4xl space-y-6">
        {header}

        <StatusBanner
          captains={captains}
          lobby={lobby}
          role={role}
          state={state}
        />

        <StepTracker actions={actions} lobby={lobby} state={state} />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {lobby.mapPool.map((mapKey) => {
            const outcome = outcomes.get(mapKey) ?? { kind: "available" };
            const isSelectable =
              isMyTurn && !isPending && outcome.kind === "available";

            return (
              <MapCard
                isSelectable={isSelectable}
                isSelected={selectedMap === mapKey}
                key={mapKey}
                lobby={lobby}
                mapKey={mapKey}
                onSelect={() =>
                  setSelectedMap((current) =>
                    current === mapKey ? null : mapKey,
                  )
                }
                outcome={outcome}
                pendingAction={pendingAction}
              />
            );
          })}
        </div>

        {isMyTurn ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!selectedMap || isPending}
              onClick={confirmSelection}
              size="lg"
              variant={pendingAction === "BAN" ? "destructive" : "default"}
            >
              {isPending
                ? "Submitting…"
                : selectedMap
                  ? `${pendingAction === "BAN" ? "Ban" : "Pick"} ${mapLabel(selectedMap)}`
                  : `Select a map to ${pendingAction === "BAN" ? "ban" : "pick"}`}
            </Button>
            {selectedMap && !isPending ? (
              <Button
                onClick={() => setSelectedMap(null)}
                size="lg"
                variant="ghost"
              >
                Cancel
              </Button>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {lobby.status !== "WAITING" ? (
          <MatchSummary lobby={lobby} state={state} />
        ) : null}
      </section>
    </main>
  );
}
