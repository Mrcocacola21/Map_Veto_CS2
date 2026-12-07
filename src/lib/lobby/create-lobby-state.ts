export type CreatedLobby = {
  captainAInviteToken: string;
  captainBInviteToken: string;
  code: string;
};

export type CreateLobbyActionState =
  | {
      fieldErrors?: Record<string, string[] | undefined>;
      message: null;
      status: "idle";
    }
  | {
      fieldErrors?: Record<string, string[] | undefined>;
      message: string;
      status: "error";
    }
  | {
      lobby: CreatedLobby;
      message: null;
      status: "success";
    };

export const initialCreateLobbyState: CreateLobbyActionState = {
  message: null,
  status: "idle",
};
