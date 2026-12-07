type LobbyRoomShellProps = {
  lobby: {
    code: string;
    format: string;
    mapPool: string[];
    matchName: string | null;
    status: string;
    teamAName: string;
    teamBName: string;
  };
  role: "CAPTAIN_A" | "CAPTAIN_B" | "OBSERVER";
};

function formatRole(role: LobbyRoomShellProps["role"]) {
  if (role === "CAPTAIN_A") {
    return "Captain A";
  }

  if (role === "CAPTAIN_B") {
    return "Captain B";
  }

  return "Observer";
}

export function LobbyRoomShell({ lobby, role }: LobbyRoomShellProps) {
  const isClosed = lobby.status === "CLOSED";

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16 sm:py-20">
      <section className="w-full max-w-2xl space-y-6">
        <div className="border-l border-primary/40 pl-6">
          <p className="font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
            Lobby {lobby.code}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {lobby.matchName ?? `${lobby.teamAName} vs ${lobby.teamBName}`}
          </h1>
          <p className="mt-3 leading-7 text-muted-foreground">
            {lobby.teamAName} vs {lobby.teamBName} · {lobby.format}
          </p>
        </div>

        <div className="grid gap-4 rounded-lg border border-border bg-card p-5 sm:grid-cols-2 sm:p-6">
          <div>
            <p className="text-sm text-muted-foreground">Your role</p>
            <p className="mt-1 font-medium">{formatRole(role)}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Lobby status</p>
            <p className="mt-1 font-medium">{lobby.status}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-sm text-muted-foreground">Map pool</p>
            <p className="mt-1 text-sm leading-6">
              {lobby.mapPool.join(" · ")}
            </p>
          </div>
        </div>

        <p className="rounded-lg border border-border bg-card p-5 text-sm leading-6 text-muted-foreground">
          {isClosed
            ? "This lobby is closed and available in read-only mode."
            : "Lobby access is confirmed. The map veto interface will be added in a later phase."}
        </p>
      </section>
    </main>
  );
}
