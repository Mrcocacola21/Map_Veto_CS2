"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState, useTransition } from "react";

import { closeLobby, performVetoAction } from "@/app/veto/[code]/actions";
import { MapTile, type MapTileState } from "@/components/maps/map-tile";
import { Button } from "@/components/ui/button";
import {
  type LobbyConnectionStatus,
  useLobbyRealtime,
} from "@/components/veto/use-lobby-realtime";
import { ACTIVE_MAP_POOL } from "@/config/maps";
import { cn } from "@/lib/utils";
import { deriveVetoState } from "@/lib/veto/engine";
import { getVetoSequence } from "@/lib/veto/sequences";
import type {
  CaptainRole,
  MatchFormat,
  SeriesMap,
  Side,
  VetoAction,
  VetoActionType,
  VetoState,
} from "@/lib/veto/types";

export type VetoRoomRole = CaptainRole | "OBSERVER";

export type VetoRoomProps = {
  actions: VetoAction[];
  captains: { a: boolean; b: boolean };
  isCreator: boolean;
  /** Map artwork found in public/maps, keyed by map key. */
  mapImages: Record<string, string>;
  lobby: {
    code: string;
    format: MatchFormat;
    id: string;
    mapPool: string[];
    matchName: string | null;
    status: string;
    teamAName: string;
    teamBName: string;
    version: number;
  };
  role: VetoRoomRole;
};

type Lobby = VetoRoomProps["lobby"];

type MapOutcome =
  | { kind: "available" }
  | { kind: "ban"; by: CaptainRole }
  | { kind: "pick"; by: CaptainRole; series: SeriesMap }
  | { kind: "decider"; series: SeriesMap };

const MAP_LABELS = new Map<string, string>(
  ACTIVE_MAP_POOL.map(({ key, label }) => [key, label]),
);

const teamTone: Record<CaptainRole, string> = {
  CAPTAIN_A: "text-sky-400",
  CAPTAIN_B: "text-amber-400",
};

function mapLabel(mapKey: string) {
  return MAP_LABELS.get(mapKey) ?? mapKey;
}

function teamName(role: CaptainRole, lobby: Lobby) {
  return role === "CAPTAIN_A" ? lobby.teamAName : lobby.teamBName;
}

function otherCaptain(role: CaptainRole): CaptainRole {
  return role === "CAPTAIN_A" ? "CAPTAIN_B" : "CAPTAIN_A";
}

function otherSide(side: Side): Side {
  return side === "CT" ? "T" : "CT";
}

function roleLabel(role: VetoRoomRole, lobby: Lobby) {
  return role === "OBSERVER"
    ? "Observer"
    : `Captain · ${teamName(role, lobby)}`;
}

function describeAction(action: VetoActionType) {
  if (action === "SIDE") {
    return "choose a starting side";
  }

  return action === "BAN" ? "ban a map" : "pick a map";
}

function safeDeriveState(lobby: Lobby, actions: VetoAction[]) {
  try {
    return deriveVetoState({
      actions,
      format: lobby.format,
      mapPool: lobby.mapPool,
    });
  } catch {
    return null;
  }
}

function getMapOutcomes(actions: VetoAction[], state: VetoState) {
  const outcomes = new Map<string, MapOutcome>();

  for (const action of actions) {
    if (action.actionType === "BAN") {
      outcomes.set(action.mapKey, { by: action.actorRole, kind: "ban" });
    }
  }

  for (const series of state.series) {
    outcomes.set(
      series.mapKey,
      series.pickedBy
        ? { by: series.pickedBy, kind: "pick", series }
        : { kind: "decider", series },
    );
  }

  return outcomes;
}

function SideLine({ lobby, series }: { lobby: Lobby; series: SeriesMap }) {
  if (!series.sideChosenBy || !series.side) {
    return null;
  }

  const chooser = series.sideChosenBy;
  const other = otherCaptain(chooser);

  return (
    <>
      <span className={teamTone[chooser]}>{teamName(chooser, lobby)}</span>{" "}
      {series.side} ·{" "}
      <span className={teamTone[other]}>{teamName(other, lobby)}</span>{" "}
      {otherSide(series.side)}
    </>
  );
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
        "rounded-lg border p-4 text-sm leading-6 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-top-1",
        tone === "active" &&
          "border-primary/50 bg-primary/10 text-foreground shadow-[0_0_24px_-8px] shadow-primary/40",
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

function StatusBanner({
  captains,
  lobby,
  role,
  state,
}: {
  captains: VetoRoomProps["captains"];
  lobby: Lobby;
  role: VetoRoomRole;
  state: VetoState;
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
  const action = state.expectedAction;

  if (!actor || !action) {
    return null;
  }

  const target =
    action === "SIDE" && state.sideTargetMap
      ? ` on ${mapLabel(state.sideTargetMap)}`
      : "";

  if (role === actor) {
    return (
      <Banner tone="active">
        <span className="font-semibold">Your turn</span> —{" "}
        {action === "SIDE"
          ? "choose your starting side"
          : describeAction(action)}
        {target}.
      </Banner>
    );
  }

  return (
    <Banner tone="muted">
      Waiting for{" "}
      <span className={cn("font-medium", teamTone[actor])}>
        {teamName(actor, lobby)}
      </span>{" "}
      to {describeAction(action)}
      {target}.
    </Banner>
  );
}

function StepTracker({
  actions,
  lobby,
  state,
}: {
  actions: VetoAction[];
  lobby: Lobby;
  state: VetoState;
}) {
  const started = lobby.status !== "WAITING";
  const sequence = getVetoSequence(lobby.format);
  const deciderSeries = state.series.find((map) => map.pickedBy === null);

  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]">
      {sequence.map((step, index) => {
        const action = actions[index];
        const isCurrent = started && state.currentStep === step.step;

        return (
          <li
            className={cn(
              "rounded-md border px-3 py-2 text-xs transition-colors duration-300",
              isCurrent
                ? "border-primary/60 bg-primary/10"
                : "border-border bg-card",
              !action && !isCurrent && "opacity-60",
            )}
            key={step.step}
          >
            <p className="flex items-center gap-1.5 font-mono tracking-wide text-muted-foreground uppercase">
              {isCurrent ? (
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full rounded-full bg-primary opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
                </span>
              ) : null}
              {index + 1}. {step.actionType}
            </p>
            <p className={cn("mt-0.5 truncate", teamTone[step.actorRole])}>
              {teamName(step.actorRole, lobby)}
            </p>
            <p
              className="mt-0.5 truncate font-medium text-foreground motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
              key={
                action ? `${action.sequence}` : isCurrent ? "current" : "empty"
              }
            >
              {action
                ? action.actionType === "SIDE"
                  ? `${action.side} · ${mapLabel(action.mapKey)}`
                  : mapLabel(action.mapKey)
                : isCurrent
                  ? "…"
                  : "—"}
            </p>
          </li>
        );
      })}
      {lobby.format === "BO3" ? (
        <li
          className={cn(
            "rounded-md border px-3 py-2 text-xs",
            deciderSeries
              ? "border-emerald-500/40 bg-emerald-500/10"
              : "border-border bg-card opacity-60",
          )}
        >
          <p className="font-mono tracking-wide text-muted-foreground uppercase">
            Decider
          </p>
          <p className="mt-0.5 text-muted-foreground">Knife</p>
          <p className="mt-0.5 truncate font-medium text-foreground">
            {deciderSeries ? mapLabel(deciderSeries.mapKey) : "—"}
          </p>
        </li>
      ) : null}
    </ol>
  );
}

function tileFor(
  outcome: MapOutcome,
  lobby: Lobby,
  isSelected: boolean,
  pendingAction: VetoActionType | null,
): { badge?: ReactNode; caption?: ReactNode; state: MapTileState } {
  if (outcome.kind === "ban") {
    return {
      badge: (
        <span className={teamTone[outcome.by]}>
          {teamName(outcome.by, lobby)} ban
        </span>
      ),
      state: "banned",
    };
  }

  if (outcome.kind === "pick") {
    return {
      badge: (
        <span className={teamTone[outcome.by]}>
          {teamName(outcome.by, lobby)} pick
        </span>
      ),
      caption: <SideLine lobby={lobby} series={outcome.series} />,
      state: "picked",
    };
  }

  if (outcome.kind === "decider") {
    return {
      badge: <span className="text-amber-200">Decider</span>,
      caption: outcome.series.sideChosenBy ? (
        <SideLine lobby={lobby} series={outcome.series} />
      ) : lobby.format === "BO3" ? (
        "Knife for sides"
      ) : undefined,
      state: "decider",
    };
  }

  if (isSelected && pendingAction === "BAN") {
    return { caption: "Selected to ban", state: "selected-ban" };
  }

  if (isSelected && pendingAction === "PICK") {
    return { caption: "Selected to pick", state: "selected-pick" };
  }

  return { state: "available" };
}

function SeriesSummary({ lobby, state }: { lobby: Lobby; state: VetoState }) {
  const slots = lobby.format === "BO3" ? 3 : 1;
  const rows = Array.from({ length: slots }, (_, index) => {
    const series = state.series[index] ?? null;
    let source = "TBD";

    if (series?.pickedBy) {
      source = `${teamName(series.pickedBy, lobby)} pick`;
    } else if (series) {
      source = lobby.format === "BO3" ? "Decider" : "Last map standing";
    }

    return { index, series, source };
  });

  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
        {lobby.format === "BO3" ? "Series" : "Match"}
      </h2>
      <ol className={cn("mt-3 grid gap-4", slots === 3 && "sm:grid-cols-3")}>
        {rows.map(({ index, series, source }) => (
          <li key={index}>
            <p className="text-xs text-muted-foreground">Map {index + 1}</p>
            <p
              className="mt-0.5 text-lg font-semibold motion-safe:animate-in motion-safe:duration-300 motion-safe:zoom-in-95 motion-safe:fade-in"
              key={series?.mapKey ?? "tbd"}
            >
              {series ? mapLabel(series.mapKey) : "TBD"}
            </p>
            <p className="text-xs text-muted-foreground">{source}</p>
            {series ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {series.sideChosenBy ? (
                  <SideLine lobby={lobby} series={series} />
                ) : series.pickedBy === null && lobby.format === "BO3" ? (
                  "Sides by knife round"
                ) : (
                  "Side pending"
                )}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

function SideChooser({
  disabled,
  mapKey,
  onSelect,
  selectedSide,
}: {
  disabled: boolean;
  mapKey: string;
  onSelect: (side: Side) => void;
  selectedSide: Side | null;
}) {
  return (
    <section className="rounded-lg border border-primary/50 bg-primary/5 p-5 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-2">
      <h2 className="text-sm font-medium">
        Your starting side on {mapLabel(mapKey)}
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {(["CT", "T"] as const).map((side) => (
          <button
            aria-pressed={selectedSide === side}
            className={cn(
              "rounded-lg border px-4 py-5 text-center transition-[background-color,border-color,box-shadow] duration-200",
              "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              selectedSide === side
                ? side === "CT"
                  ? "border-sky-400 bg-sky-500/15"
                  : "border-amber-400 bg-amber-500/15"
                : "border-border bg-card hover:border-primary/60",
              disabled && "pointer-events-none opacity-60",
            )}
            disabled={disabled}
            key={side}
            onClick={() => onSelect(side)}
            type="button"
          >
            <span className="block text-2xl font-semibold">{side}</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {side === "CT" ? "Counter-Terrorists" : "Terrorists"}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function CloseLobbyControl({ lobbyCode }: { lobbyCode: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function close() {
    setError(null);
    startTransition(async () => {
      const result = await closeLobby(lobbyCode);

      if (result.status === "error") {
        setError(result.message);
      }

      setConfirming(false);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
      {confirming ? (
        <>
          <span className="text-sm text-muted-foreground">
            Close the lobby for everyone? The veto becomes read-only.
          </span>
          <Button
            disabled={isPending}
            onClick={close}
            size="sm"
            variant="destructive"
          >
            {isPending ? "Closing…" : "Close lobby"}
          </Button>
          <Button
            disabled={isPending}
            onClick={() => setConfirming(false)}
            size="sm"
            variant="ghost"
          >
            Cancel
          </Button>
        </>
      ) : (
        <Button onClick={() => setConfirming(true)} size="sm" variant="ghost">
          Close lobby…
        </Button>
      )}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function VetoRoom({
  actions,
  captains,
  isCreator,
  lobby,
  mapImages,
  role,
}: VetoRoomProps) {
  const router = useRouter();
  const [selectedMap, setSelectedMap] = useState<string | null>(null);
  const [selectedSide, setSelectedSide] = useState<Side | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const state = useMemo(
    () => safeDeriveState(lobby, actions),
    [lobby, actions],
  );

  const isLive =
    lobby.status === "WAITING" || lobby.status === "VETO_IN_PROGRESS";
  const connectionStatus = useLobbyRealtime(lobby.id, isLive);

  // A new server version invalidates any local selection.
  const [seenVersion, setSeenVersion] = useState(lobby.version);
  if (seenVersion !== lobby.version) {
    setSeenVersion(lobby.version);
    setSelectedMap(null);
    setSelectedSide(null);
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
  const sideTargetMap = state.sideTargetMap;
  const isSideTurn = pendingAction === "SIDE" && sideTargetMap !== null;
  const canConfirm = isSideTurn ? selectedSide !== null : selectedMap !== null;

  function confirmSelection() {
    if (!pendingAction) {
      return;
    }

    const mapKey = isSideTurn ? sideTargetMap : selectedMap;
    const side = isSideTurn ? selectedSide : null;

    if (!mapKey || (isSideTurn && !side)) {
      return;
    }

    setError(null);

    startTransition(async () => {
      const result = await performVetoAction({
        actionType: pendingAction,
        expectedVersion: lobby.version,
        lobbyCode: lobby.code,
        mapKey,
        side,
      });

      if (result.status === "error") {
        setError(result.message);
      }

      setSelectedMap(null);
      setSelectedSide(null);
      router.refresh();
    });
  }

  let confirmLabel = "Submitting…";

  if (!isPending) {
    if (isSideTurn) {
      confirmLabel = selectedSide
        ? `Start ${selectedSide} on ${mapLabel(sideTargetMap)}`
        : "Select a side";
    } else if (selectedMap) {
      confirmLabel = `${pendingAction === "BAN" ? "Ban" : "Pick"} ${mapLabel(selectedMap)}`;
    } else {
      confirmLabel = `Select a map to ${pendingAction === "BAN" ? "ban" : "pick"}`;
    }
  }

  return (
    <main className="flex flex-1 justify-center px-6 py-16 sm:py-20">
      <section className="w-full max-w-4xl space-y-6">
        {header}

        <StatusBanner
          captains={captains}
          key={`${lobby.status}-${state.currentStep}-${captains.a}-${captains.b}`}
          lobby={lobby}
          role={role}
          state={state}
        />

        <StepTracker actions={actions} lobby={lobby} state={state} />

        {isSideTurn ? (
          <SideChooser
            disabled={isPending}
            mapKey={sideTargetMap}
            onSelect={setSelectedSide}
            selectedSide={selectedSide}
          />
        ) : null}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {lobby.mapPool.map((mapKey, index) => {
            const outcome = outcomes.get(mapKey) ?? { kind: "available" };
            const isSelectable =
              isMyTurn &&
              !isSideTurn &&
              !isPending &&
              outcome.kind === "available";
            const tile = tileFor(
              outcome,
              lobby,
              selectedMap === mapKey,
              pendingAction,
            );

            return (
              <MapTile
                badge={tile.badge}
                caption={tile.caption}
                imageSrc={mapImages[mapKey]}
                index={index}
                key={mapKey}
                label={mapLabel(mapKey)}
                mapKey={mapKey}
                onSelect={() =>
                  setSelectedMap((current) =>
                    current === mapKey ? null : mapKey,
                  )
                }
                selectable={isSelectable}
                state={tile.state}
              />
            );
          })}
        </div>

        {isMyTurn ? (
          <div className="flex flex-wrap items-center gap-3 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in">
            <Button
              disabled={!canConfirm || isPending}
              onClick={confirmSelection}
              size="lg"
              variant={pendingAction === "BAN" ? "destructive" : "default"}
            >
              {confirmLabel}
            </Button>
            {(selectedMap || selectedSide) && !isPending ? (
              <Button
                onClick={() => {
                  setSelectedMap(null);
                  setSelectedSide(null);
                }}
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
          <SeriesSummary lobby={lobby} state={state} />
        ) : null}

        {isCreator && lobby.status !== "CLOSED" ? (
          <CloseLobbyControl lobbyCode={lobby.code} />
        ) : null}
      </section>
    </main>
  );
}
