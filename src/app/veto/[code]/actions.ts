"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { normalizeLobbyCode } from "@/lib/lobby/code";
import {
  getJoinErrorMessage,
  parseCaptainInviteFormData,
} from "@/lib/lobby/join";
import type {
  JoinLobbyActionState,
  JoinLobbyErrorCode,
} from "@/lib/lobby/join-state";
import { verifyLobbyPassword } from "@/lib/lobby/password";
import { hashInviteToken } from "@/lib/lobby/tokens";
import { validateJoinLobbyForm } from "@/lib/lobby/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import type {
  CloseLobbyErrorCode,
  CloseLobbyResult,
  PerformVetoActionInput,
  PerformVetoActionResult,
  VetoActionErrorCode,
} from "@/lib/veto/action-state";
import { deriveVetoState, validateVetoAction } from "@/lib/veto/engine";
import { VetoError } from "@/lib/veto/errors";
import { isMatchFormat } from "@/lib/veto/sequences";
import { toDomainVetoActions } from "@/lib/veto/persisted-actions";

function errorState(code: JoinLobbyErrorCode): JoinLobbyActionState {
  return {
    code,
    message: getJoinErrorMessage(code),
    status: "error",
  };
}

function captainSlotOccupiedState(role: "CAPTAIN_A" | "CAPTAIN_B") {
  const seat = role === "CAPTAIN_A" ? "A" : "B";

  return {
    code: "CAPTAIN_SLOT_OCCUPIED" as const,
    message: `Captain ${seat} slot is already occupied.`,
    status: "error" as const,
  };
}

function getRpcErrorCode(error: { code?: string; message?: string }) {
  if (error.message === "LOBBY_NOT_FOUND") {
    return "LOBBY_NOT_FOUND" as const;
  }

  if (error.message === "LOBBY_CLOSED") {
    return "LOBBY_CLOSED" as const;
  }

  if (error.message === "CAPTAIN_SLOT_OCCUPIED") {
    return "CAPTAIN_SLOT_OCCUPIED" as const;
  }

  if (error.message === "CAPTAIN_INVITE_ALREADY_CLAIMED") {
    return "CAPTAIN_INVITE_ALREADY_CLAIMED" as const;
  }

  if (error.message === "INVALID_CAPTAIN_TOKEN") {
    return "INVALID_CAPTAIN_TOKEN" as const;
  }

  if (error.message === "ALREADY_ASSIGNED_CAPTAIN_ROLE") {
    return "ALREADY_ASSIGNED_CAPTAIN_ROLE" as const;
  }

  return null;
}

function vetoError(
  code: VetoActionErrorCode,
): Extract<PerformVetoActionResult, { status: "error" }> {
  const messages: Record<VetoActionErrorCode, string> = {
    AUTH_REQUIRED: "An active session is required to perform a veto action.",
    CAPTAIN_REQUIRED: "Only captains can perform veto actions.",
    INVALID_SIDE: "Choose CT or T as the starting side.",
    LOBBY_CLOSED: "This lobby is closed.",
    LOBBY_NOT_FOUND: "Lobby not found.",
    MAP_NOT_AVAILABLE: "This map is no longer available.",
    MAP_NOT_IN_POOL: "This map is not in the lobby map pool.",
    NOT_LOBBY_MEMBER: "You are not a member of this lobby.",
    NOT_YOUR_TURN: "It is not your turn to act.",
    VERSION_CONFLICT: "The veto state changed. Refresh and try again.",
    VETO_ACTION_FAILED: "Unable to perform the veto action. Please try again.",
    VETO_ALREADY_COMPLETED: "This veto is already completed.",
    VETO_NOT_STARTED: "The veto has not started yet.",
    VETO_STATE_INCONSISTENT: "The veto state is inconsistent.",
    WRONG_ACTION: "That action is not valid for the current veto step.",
  };

  return { code, message: messages[code], status: "error" };
}

function getVetoRpcErrorCode(error: { message?: string }) {
  const code = error.message as VetoActionErrorCode | undefined;

  return code && code in vetoErrorCodes ? code : null;
}

const vetoErrorCodes: Record<VetoActionErrorCode, true> = {
  AUTH_REQUIRED: true,
  CAPTAIN_REQUIRED: true,
  INVALID_SIDE: true,
  LOBBY_CLOSED: true,
  LOBBY_NOT_FOUND: true,
  MAP_NOT_AVAILABLE: true,
  MAP_NOT_IN_POOL: true,
  NOT_LOBBY_MEMBER: true,
  NOT_YOUR_TURN: true,
  VERSION_CONFLICT: true,
  VETO_ACTION_FAILED: true,
  VETO_ALREADY_COMPLETED: true,
  VETO_NOT_STARTED: true,
  VETO_STATE_INCONSISTENT: true,
  WRONG_ACTION: true,
};

function isValidVetoInput(input: unknown): input is PerformVetoActionInput {
  if (typeof input !== "object" || input === null) {
    return false;
  }

  const candidate = input as Record<string, unknown>;

  return (
    typeof candidate.lobbyCode === "string" &&
    typeof candidate.mapKey === "string" &&
    (candidate.actionType === "BAN" ||
      candidate.actionType === "PICK" ||
      candidate.actionType === "SIDE") &&
    (candidate.side === null ||
      candidate.side === "CT" ||
      candidate.side === "T") &&
    typeof candidate.expectedVersion === "number" &&
    Number.isSafeInteger(candidate.expectedVersion) &&
    candidate.expectedVersion >= 0
  );
}

export async function performVetoAction(
  input: PerformVetoActionInput,
): Promise<PerformVetoActionResult> {
  if (!isValidVetoInput(input)) {
    return vetoError("VETO_ACTION_FAILED");
  }

  const lobbyCode = normalizeLobbyCode(input.lobbyCode);

  if (!lobbyCode) {
    return vetoError("LOBBY_NOT_FOUND");
  }

  try {
    const { error: authError, user } = await getCurrentUser();

    if (authError || !user) {
      return vetoError("AUTH_REQUIRED");
    }

    const supabase = await createClient();
    const { data: lobby, error: lobbyError } = await supabase
      .from("lobbies")
      .select("id, code, format, map_pool, status, current_veto_step, version")
      .eq("code", lobbyCode)
      .maybeSingle();

    if (lobbyError) {
      console.error("Veto lobby preflight failed.", { category: "lobby_read" });
      return vetoError("VETO_ACTION_FAILED");
    }

    if (!lobby) {
      return vetoError("LOBBY_NOT_FOUND");
    }

    const { data: membership, error: membershipError } = await supabase
      .from("lobby_members")
      .select("role")
      .eq("lobby_id", lobby.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) {
      console.error("Veto membership preflight failed.", {
        category: "membership_read",
      });
      return vetoError("VETO_ACTION_FAILED");
    }

    if (!membership) {
      return vetoError("NOT_LOBBY_MEMBER");
    }

    if (membership.role === "OBSERVER") {
      return vetoError("CAPTAIN_REQUIRED");
    }

    if (membership.role !== "CAPTAIN_A" && membership.role !== "CAPTAIN_B") {
      return vetoError("CAPTAIN_REQUIRED");
    }

    if (lobby.status === "WAITING") {
      return vetoError("VETO_NOT_STARTED");
    }

    if (lobby.status === "CLOSED") {
      return vetoError("LOBBY_CLOSED");
    }

    if (lobby.status === "FINISHED") {
      return vetoError("VETO_ALREADY_COMPLETED");
    }

    if (lobby.status !== "VETO_IN_PROGRESS") {
      return vetoError("VETO_STATE_INCONSISTENT");
    }

    if (lobby.version !== input.expectedVersion) {
      return vetoError("VERSION_CONFLICT");
    }

    const { data: persistedActions, error: actionsError } = await supabase
      .from("veto_actions")
      .select("sequence, actor_role, action_type, map_key, side")
      .eq("lobby_id", lobby.id)
      .order("sequence", { ascending: true });

    if (actionsError) {
      console.error("Veto history preflight failed.", {
        category: "history_read",
      });
      return vetoError("VETO_ACTION_FAILED");
    }

    const actions = toDomainVetoActions(persistedActions);

    if (
      !actions ||
      !Array.isArray(lobby.map_pool) ||
      !isMatchFormat(lobby.format)
    ) {
      return vetoError("VETO_STATE_INCONSISTENT");
    }

    let vetoState;

    try {
      vetoState = deriveVetoState({
        actions,
        format: lobby.format,
        mapPool: lobby.map_pool,
      });
    } catch (error) {
      if (error instanceof VetoError) {
        return vetoError("VETO_STATE_INCONSISTENT");
      }

      throw error;
    }

    if (lobby.current_veto_step !== vetoState.currentStep) {
      return vetoError("VETO_STATE_INCONSISTENT");
    }

    const validation = validateVetoAction({
      actions,
      format: lobby.format,
      mapPool: lobby.map_pool,
      proposedAction: {
        actionType: input.actionType,
        actorRole: membership.role,
        mapKey: input.mapKey,
        side: input.side,
      },
    });

    if (!validation.valid) {
      if (validation.error === "WRONG_ACTOR") {
        return vetoError("NOT_YOUR_TURN");
      }

      if (
        validation.error === "INVALID_HISTORY" ||
        validation.error === "INVALID_MAP_POOL" ||
        validation.error === "INVALID_FORMAT"
      ) {
        return vetoError("VETO_STATE_INCONSISTENT");
      }

      return vetoError(validation.error);
    }

    const { data: result, error: rpcError } = await supabase.rpc(
      "perform_veto_action",
      {
        p_action_type: input.actionType,
        p_expected_version: input.expectedVersion,
        p_lobby_id: lobby.id,
        p_map_key: input.mapKey,
        p_side: input.side,
      },
    );

    if (rpcError) {
      const code = getVetoRpcErrorCode(rpcError);

      if (code) {
        return vetoError(code);
      }

      console.error("Veto action RPC failed.", { category: "veto_rpc" });
      return vetoError("VETO_ACTION_FAILED");
    }

    const mutation = Array.isArray(result) ? result[0] : null;

    if (
      !mutation ||
      typeof mutation.current_veto_step !== "string" ||
      typeof mutation.version !== "number"
    ) {
      console.error("Veto action RPC returned an invalid result.");
      return vetoError("VETO_ACTION_FAILED");
    }

    revalidatePath(`/veto/${lobbyCode}`);

    return {
      currentStep: mutation.current_veto_step,
      status: "success",
      version: mutation.version,
    };
  } catch {
    console.error("Veto action failed.", { category: "veto_action" });
    return vetoError("VETO_ACTION_FAILED");
  }
}

export async function joinLobby(
  _previousState: JoinLobbyActionState,
  formData: FormData,
): Promise<JoinLobbyActionState> {
  const codeValues = formData.getAll("code");
  const rawCode =
    codeValues.length === 1 && typeof codeValues[0] === "string"
      ? codeValues[0]
      : null;
  const code = typeof rawCode === "string" ? normalizeLobbyCode(rawCode) : null;
  const invite = parseCaptainInviteFormData(formData);
  const validation = validateJoinLobbyForm(formData);

  if (!code) {
    return errorState("LOBBY_NOT_FOUND");
  }

  if (invite.type === "invalid") {
    return errorState("INVALID_CAPTAIN_TOKEN");
  }

  if (!validation.success) {
    return {
      fieldErrors: validation.error.flatten().fieldErrors,
      message: "Please correct the highlighted fields.",
      status: "error",
    };
  }

  try {
    const { error: authError, user } = await getCurrentUser();

    if (authError || !user) {
      return errorState("AUTH_REQUIRED");
    }

    const admin = createAdminClient();
    const { data: lobby, error: lobbyError } = await admin
      .from("lobbies")
      .select("id, code, status, password_hash")
      .eq("code", code)
      .maybeSingle();

    if (lobbyError) {
      console.error("Lobby join lookup failed.", { category: "lobby_lookup" });
      return errorState("JOIN_FAILED");
    }

    if (!lobby) {
      return errorState("LOBBY_NOT_FOUND");
    }

    if (lobby.status === "CLOSED") {
      return errorState("LOBBY_CLOSED");
    }

    const passwordMatches = await verifyLobbyPassword(
      validation.data.password,
      lobby.password_hash,
    );

    if (!passwordMatches) {
      return errorState("INVALID_PASSWORD");
    }

    const { error: joinError } =
      invite.type === "captain"
        ? await admin.rpc("claim_captain_invite", {
            p_lobby_id: lobby.id,
            p_presented_token_hash: hashInviteToken(invite.token),
            p_requested_role: invite.role,
            p_user_id: user.id,
          })
        : await admin.rpc("complete_observer_join", {
            p_lobby_id: lobby.id,
            p_user_id: user.id,
          });

    if (joinError) {
      const code = getRpcErrorCode(joinError);

      if (code === "CAPTAIN_SLOT_OCCUPIED" && invite.type === "captain") {
        return captainSlotOccupiedState(invite.role);
      }

      if (code) {
        return errorState(code);
      }

      console.error("Lobby join mutation failed.", {
        category: "join_mutation",
      });
      return errorState("JOIN_FAILED");
    }
  } catch {
    console.error("Lobby join action failed.", { category: "join_action" });
    return errorState("JOIN_FAILED");
  }

  redirect(`/veto/${code}`);
}

function closeError(code: CloseLobbyErrorCode): CloseLobbyResult {
  const messages: Record<CloseLobbyErrorCode, string> = {
    AUTH_REQUIRED: "An active session is required to close the lobby.",
    CLOSE_FAILED: "Unable to close the lobby. Please try again.",
    LOBBY_CLOSED: "This lobby is already closed.",
    LOBBY_NOT_FOUND: "Lobby not found.",
    NOT_LOBBY_CREATOR: "Only the lobby creator can close it.",
  };

  return { code, message: messages[code], status: "error" };
}

export async function closeLobby(lobbyCode: string): Promise<CloseLobbyResult> {
  const code =
    typeof lobbyCode === "string" ? normalizeLobbyCode(lobbyCode) : null;

  if (!code) {
    return closeError("LOBBY_NOT_FOUND");
  }

  try {
    const { error: authError, user } = await getCurrentUser();

    if (authError || !user) {
      return closeError("AUTH_REQUIRED");
    }

    const supabase = await createClient();
    const { data: lobby, error: lobbyError } = await supabase
      .from("lobbies")
      .select("id")
      .eq("code", code)
      .maybeSingle();

    if (lobbyError) {
      console.error("Lobby close lookup failed.", { category: "lobby_read" });
      return closeError("CLOSE_FAILED");
    }

    if (!lobby) {
      return closeError("LOBBY_NOT_FOUND");
    }

    const { error } = await supabase.rpc("close_lobby", {
      p_lobby_id: lobby.id,
    });

    if (error) {
      if (
        error.message === "NOT_LOBBY_CREATOR" ||
        error.message === "LOBBY_CLOSED" ||
        error.message === "LOBBY_NOT_FOUND" ||
        error.message === "AUTH_REQUIRED"
      ) {
        return closeError(error.message);
      }

      console.error("Lobby close RPC failed.", { category: "close_rpc" });
      return closeError("CLOSE_FAILED");
    }

    revalidatePath(`/veto/${code}`);
    return { status: "success" };
  } catch {
    console.error("Lobby close action failed.", { category: "close_action" });
    return closeError("CLOSE_FAILED");
  }
}
