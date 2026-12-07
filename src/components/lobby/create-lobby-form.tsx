"use client";

import { useActionState } from "react";

import { createLobby } from "@/app/create/actions";
import { ACTIVE_MAP_POOL } from "@/config/maps";
import { MapTile } from "@/components/maps/map-tile";
import { useAnonymousSession } from "@/components/auth/anonymous-session-provider";
import { Button } from "@/components/ui/button";
import { initialCreateLobbyState } from "@/lib/lobby/create-lobby-state";

import { LobbyCreatedResult } from "./lobby-created-result";

const FORMAT_OPTIONS = [
  {
    description:
      "Ban, ban, pick, pick, ban, ban. The opponent of each picker chooses the starting side; knife for the decider.",
    label: "Best of 3",
    value: "BO3",
  },
  {
    description:
      "Six alternating bans. Team A chooses the starting side on the last map.",
    label: "Best of 1",
    value: "BO1",
  },
] as const;

function FieldError({ errors }: { errors?: string[] }) {
  const error = errors?.[0];

  return error ? (
    <p className="mt-1.5 text-sm text-destructive">{error}</p>
  ) : null;
}

export function CreateLobbyForm({
  mapImages,
}: {
  mapImages: Record<string, string>;
}) {
  const { error: sessionError, status: sessionStatus } = useAnonymousSession();
  const [state, formAction, isPending] = useActionState(
    createLobby,
    initialCreateLobbyState,
  );

  if (state.status === "success") {
    return <LobbyCreatedResult {...state.lobby} />;
  }

  const isSessionLoading = sessionStatus === "loading";
  const isSubmitDisabled = isPending || sessionStatus !== "ready";

  return (
    <form action={formAction} className="w-full max-w-2xl space-y-6" noValidate>
      <div className="border-l border-primary/40 pl-6">
        <p className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
          Match control
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          Create lobby
        </h1>
        <p className="mt-3 max-w-xl leading-7 text-muted-foreground">
          Set up a password-protected BO1 or BO3 veto session and share the
          captain links when it is ready.
        </p>
      </div>

      <div className="grid gap-5 rounded-lg border border-border bg-card p-5 sm:p-6">
        <label className="grid gap-2 text-sm font-medium" htmlFor="matchName">
          Match name{" "}
          <span className="font-normal text-muted-foreground">Optional</span>
          <input
            className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            id="matchName"
            maxLength={80}
            name="matchName"
            type="text"
          />
          <FieldError errors={state.fieldErrors?.matchName} />
        </label>

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium" htmlFor="teamAName">
            Team A
            <input
              className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
              id="teamAName"
              maxLength={50}
              name="teamAName"
              required
              type="text"
            />
            <FieldError errors={state.fieldErrors?.teamAName} />
          </label>

          <label className="grid gap-2 text-sm font-medium" htmlFor="teamBName">
            Team B
            <input
              className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
              id="teamBName"
              maxLength={50}
              name="teamBName"
              required
              type="text"
            />
            <FieldError errors={state.fieldErrors?.teamBName} />
          </label>
        </div>

        <label className="grid gap-2 text-sm font-medium" htmlFor="password">
          Password
          <input
            className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            id="password"
            minLength={6}
            name="password"
            required
            type="password"
          />
          <FieldError errors={state.fieldErrors?.password} />
        </label>

        <fieldset className="grid gap-2 text-sm">
          <legend className="mb-2 font-medium">Format</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {FORMAT_OPTIONS.map((option) => (
              <label
                className="flex cursor-pointer gap-3 rounded-md border border-border bg-background p-3 transition-colors has-checked:border-primary/60 has-checked:bg-primary/10 has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
                key={option.value}
              >
                <input
                  className="mt-0.5 accent-primary"
                  defaultChecked={option.value === "BO3"}
                  name="format"
                  type="radio"
                  value={option.value}
                />
                <span>
                  <span className="font-medium">{option.label}</span>
                  <span className="mt-1 block leading-5 text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <FieldError errors={state.fieldErrors?.format} />
        </fieldset>

        <div className="grid gap-2 text-sm">
          <span className="font-medium">Map pool</span>
          <p className="text-muted-foreground">Valve Active Duty</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ACTIVE_MAP_POOL.map((map, index) => (
              <li key={map.key}>
                <MapTile
                  imageSrc={mapImages[map.key]}
                  index={index}
                  label={map.label}
                  mapKey={map.key}
                  size="sm"
                  state="available"
                />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {state.status === "error" && state.message ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : null}

      {isSessionLoading ? (
        <p className="text-sm text-muted-foreground">
          Preparing your secure session…
        </p>
      ) : null}

      {sessionStatus === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {sessionError ?? "Unable to establish a secure session."}
        </p>
      ) : null}

      <Button disabled={isSubmitDisabled} size="lg" type="submit">
        {isPending ? "Creating lobby…" : "Create lobby"}
      </Button>
    </form>
  );
}
