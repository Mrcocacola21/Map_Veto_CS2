"use client";

import { useActionState } from "react";

import { joinLobby } from "@/app/veto/[code]/actions";
import { useAnonymousSession } from "@/components/auth/anonymous-session-provider";
import { Button } from "@/components/ui/button";
import { initialJoinLobbyState } from "@/lib/lobby/join-state";

type JoinLobbyFormProps = {
  code: string;
  invite?: {
    role: "CAPTAIN_A" | "CAPTAIN_B";
    token: string;
  };
  invalidInvite?: boolean;
};

function FieldError({ errors }: { errors?: string[] }) {
  const error = errors?.[0];

  return error ? (
    <p className="mt-1.5 text-sm text-destructive">{error}</p>
  ) : null;
}

export function JoinLobbyForm({
  code,
  invite,
  invalidInvite = false,
}: JoinLobbyFormProps) {
  const { error: sessionError, status: sessionStatus } = useAnonymousSession();
  const [state, formAction, isPending] = useActionState(
    joinLobby,
    initialJoinLobbyState,
  );

  const inviteLabel =
    invite?.role === "CAPTAIN_A" ? "Captain A invite" : "Captain B invite";

  if (invalidInvite) {
    return (
      <section className="w-full max-w-xl space-y-6">
        <div className="border-l border-primary/40 pl-6">
          <p className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
            Join lobby
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {code}
          </h1>
        </div>
        <p
          className="rounded-lg border border-destructive/40 bg-card p-5 text-sm text-destructive"
          role="alert"
        >
          This captain invite is invalid.
        </p>
      </section>
    );
  }

  const isSessionLoading = sessionStatus === "loading";
  const isSubmitDisabled = isPending || sessionStatus !== "ready";

  return (
    <form action={formAction} className="w-full max-w-xl space-y-6" noValidate>
      <input name="code" type="hidden" value={code} />
      {invite ? (
        <input
          name="seat"
          type="hidden"
          value={invite.role === "CAPTAIN_A" ? "A" : "B"}
        />
      ) : null}
      {invite ? (
        <input name="token" type="hidden" value={invite.token} />
      ) : null}

      <div className="border-l border-primary/40 pl-6">
        <p className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
          Join lobby
        </p>
        <h1 className="mt-3 font-mono text-3xl font-semibold tracking-tight sm:text-4xl">
          {code}
        </h1>
        <p className="mt-3 leading-7 text-muted-foreground">
          Enter the lobby password to join this competitive map veto session.
        </p>
        {invite ? (
          <p className="mt-4 inline-flex rounded-md border border-primary/30 bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary">
            {inviteLabel}
          </p>
        ) : null}
      </div>

      <div className="grid gap-5 rounded-lg border border-border bg-card p-5 sm:p-6">
        <label className="grid gap-2 text-sm font-medium" htmlFor="password">
          Password
          <input
            autoComplete="current-password"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            id="password"
            minLength={6}
            name="password"
            required
            type="password"
          />
          <FieldError errors={state.fieldErrors?.password} />
        </label>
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
        {isPending ? "Joining lobby…" : "Join lobby"}
      </Button>
    </form>
  );
}
