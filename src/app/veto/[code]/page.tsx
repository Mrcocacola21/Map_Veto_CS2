import { JoinLobbyForm } from "@/components/lobby/join-lobby-form";
import { LobbyRoomShell } from "@/components/lobby/lobby-room-shell";
import { normalizeLobbyCode } from "@/lib/lobby/code";
import { parseCaptainInviteRequest } from "@/lib/lobby/join";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

type VetoLobbyPageProps = {
  params: Promise<{
    code: string;
  }>;
  searchParams: Promise<{
    seat?: string | string[];
    token?: string | string[];
  }>;
};

type MemberLobby = {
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

function safeQueryValue(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

function InvalidLobbyCode() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16 sm:py-20">
      <p className="rounded-lg border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
        Lobby not found.
      </p>
    </main>
  );
}

async function findMemberLobby(code: string): Promise<MemberLobby | null> {
  const { user } = await getCurrentUser();

  if (!user) {
    return null;
  }

  const supabase = await createClient();
  const { data: lobby } = await supabase
    .from("lobbies")
    .select(
      "id, code, match_name, team_a_name, team_b_name, map_pool, format, status, current_veto_step, version, created_at, updated_at",
    )
    .eq("code", code)
    .maybeSingle();

  if (!lobby) {
    return null;
  }

  const { data: membership } = await supabase
    .from("lobby_members")
    .select("role")
    .eq("lobby_id", lobby.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    membership?.role !== "CAPTAIN_A" &&
    membership?.role !== "CAPTAIN_B" &&
    membership?.role !== "OBSERVER"
  ) {
    return null;
  }

  return {
    lobby: {
      code: lobby.code,
      format: lobby.format,
      mapPool: lobby.map_pool,
      matchName: lobby.match_name,
      status: lobby.status,
      teamAName: lobby.team_a_name,
      teamBName: lobby.team_b_name,
    },
    role: membership.role,
  };
}

export default async function VetoLobbyPage({
  params,
  searchParams,
}: VetoLobbyPageProps) {
  const [{ code: rawCode }, query] = await Promise.all([params, searchParams]);
  const code = normalizeLobbyCode(rawCode);

  if (!code) {
    return <InvalidLobbyCode />;
  }

  const malformedInvite =
    Array.isArray(query.seat) || Array.isArray(query.token);
  const invite = malformedInvite
    ? { type: "invalid" as const }
    : parseCaptainInviteRequest(
        safeQueryValue(query.seat),
        safeQueryValue(query.token),
      );

  let memberLobby: MemberLobby | null = null;

  try {
    memberLobby = await findMemberLobby(code);
  } catch {
    // The join form can still establish an anonymous browser session after a
    // first visit that has no session cookie yet.
  }

  if (memberLobby) {
    if (invite.type === "captain" && invite.role === memberLobby.role) {
      redirect(`/veto/${code}`);
    }

    return <LobbyRoomShell {...memberLobby} />;
  }

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16 sm:py-20">
      <JoinLobbyForm
        code={code}
        invalidInvite={invite.type === "invalid"}
        invite={
          invite.type === "captain"
            ? { role: invite.role, token: invite.token }
            : undefined
        }
      />
    </main>
  );
}
