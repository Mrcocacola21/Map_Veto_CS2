"use server";

import { ACTIVE_MAP_POOL_KEYS } from "@/config/maps";
import { generateLobbyCode } from "@/lib/lobby/code";
import type { CreateLobbyActionState } from "@/lib/lobby/create-lobby-state";
import { hashLobbyPassword } from "@/lib/lobby/password";
import { generateInviteToken, hashInviteToken } from "@/lib/lobby/tokens";
import { validateCreateLobbyForm } from "@/lib/lobby/validation";
import { createClient } from "@/lib/supabase/server";

const MAX_LOBBY_CODE_ATTEMPTS = 5;

function isLobbyCodeCollision(error: { code?: string; message?: string }) {
  return (
    error.code === "23505" &&
    error.message?.includes("lobbies_code_key") === true
  );
}

function isCreatedLobby(value: unknown): value is {
  lobby_code: string;
  lobby_id: string;
} {
  return (
    typeof value === "object" &&
    value !== null &&
    "lobby_code" in value &&
    typeof value.lobby_code === "string" &&
    "lobby_id" in value &&
    typeof value.lobby_id === "string"
  );
}

export async function createLobby(
  _previousState: CreateLobbyActionState,
  formData: FormData,
): Promise<CreateLobbyActionState> {
  const validation = validateCreateLobbyForm(formData);

  if (!validation.success) {
    return {
      fieldErrors: validation.error.flatten().fieldErrors,
      message: "Please correct the highlighted fields.",
      status: "error",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        message: "An active session is required to create a lobby.",
        status: "error",
      };
    }

    const passwordHash = await hashLobbyPassword(validation.data.password);
    const captainAInviteToken = generateInviteToken();
    const captainBInviteToken = generateInviteToken();
    const captainATokenHash = hashInviteToken(captainAInviteToken);
    const captainBTokenHash = hashInviteToken(captainBInviteToken);

    for (let attempt = 0; attempt < MAX_LOBBY_CODE_ATTEMPTS; attempt += 1) {
      const code = generateLobbyCode();
      const { data, error } = await supabase.rpc("create_lobby", {
        p_captain_a_token_hash: captainATokenHash,
        p_captain_b_token_hash: captainBTokenHash,
        p_code: code,
        p_format: validation.data.format,
        p_map_pool: [...ACTIVE_MAP_POOL_KEYS],
        p_match_name: validation.data.matchName,
        p_password_hash: passwordHash,
        p_team_a_name: validation.data.teamAName,
        p_team_b_name: validation.data.teamBName,
      });

      if (error) {
        if (isLobbyCodeCollision(error)) {
          continue;
        }

        console.error("Lobby creation RPC failed.", { code: error.code });
        return {
          message: "Unable to create the lobby. Please try again.",
          status: "error",
        };
      }

      const createdLobby = Array.isArray(data) ? data[0] : undefined;

      if (!isCreatedLobby(createdLobby)) {
        console.error("Lobby creation RPC returned an invalid result.");
        return {
          message: "Unable to create the lobby. Please try again.",
          status: "error",
        };
      }

      return {
        lobby: {
          captainAInviteToken,
          captainBInviteToken,
          code: createdLobby.lobby_code,
        },
        message: null,
        status: "success",
      };
    }

    return {
      message: "Unable to reserve a lobby code. Please try again.",
      status: "error",
    };
  } catch {
    console.error("Lobby creation action failed.");
    return {
      message: "Unable to create the lobby. Please try again.",
      status: "error",
    };
  }
}
