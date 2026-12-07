"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

type LobbyCreatedResultProps = {
  captainAInviteToken: string;
  captainBInviteToken: string;
  code: string;
};

type CopyButtonProps = {
  value: string;
};

function CopyButton({ value }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copyValue() {
    try {
      const valueToCopy = value.startsWith("/")
        ? new URL(value, window.location.origin).toString()
        : value;

      await navigator.clipboard.writeText(valueToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button onClick={copyValue} size="sm" type="button" variant="outline">
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function ShareItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate font-mono text-sm text-foreground">
          {value}
        </p>
        <CopyButton value={value} />
      </div>
    </div>
  );
}

export function LobbyCreatedResult({
  captainAInviteToken,
  captainBInviteToken,
  code,
}: LobbyCreatedResultProps) {
  const observerPath = `/veto/${code}`;
  const captainAPath = `${observerPath}?seat=A&token=${captainAInviteToken}`;
  const captainBPath = `${observerPath}?seat=B&token=${captainBInviteToken}`;

  return (
    <section className="w-full max-w-2xl space-y-6">
      <div className="border-l border-primary/40 pl-6">
        <p className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
          Lobby created
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          Share your match links
        </h1>
        <p className="mt-3 max-w-xl leading-7 text-muted-foreground">
          Save the captain links now. Their secrets cannot be recovered from the
          database.
        </p>
      </div>

      <div className="space-y-3">
        <ShareItem label="Lobby code" value={code} />
        <ShareItem label="Captain A invite" value={captainAPath} />
        <ShareItem label="Captain B invite" value={captainBPath} />
        <ShareItem label="Observer / join link" value={observerPath} />
      </div>
    </section>
  );
}
