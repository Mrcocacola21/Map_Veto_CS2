import "server-only";

import { Buffer } from "node:buffer";

import { z } from "zod";

const MAX_PASSWORD_BYTES = 72;

const passwordSchema = z
  .string()
  .min(6, "Password must be at least 6 characters.")
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= MAX_PASSWORD_BYTES,
    `Password must be ${MAX_PASSWORD_BYTES} bytes or fewer.`,
  );

const createLobbySchema = z.object({
  format: z.enum(["BO1", "BO3"], { error: "Choose BO1 or BO3." }),
  matchName: z
    .string()
    .trim()
    .max(80, "Match name must be 80 characters or fewer.")
    .transform((value) => value || null),
  password: passwordSchema,
  teamAName: z
    .string()
    .trim()
    .min(1, "Team A name is required.")
    .max(50, "Team A name must be 50 characters or fewer."),
  teamBName: z
    .string()
    .trim()
    .min(1, "Team B name is required.")
    .max(50, "Team B name must be 50 characters or fewer."),
});

export type CreateLobbyInput = z.infer<typeof createLobbySchema>;

export function validateCreateLobbyForm(formData: FormData) {
  return createLobbySchema.safeParse({
    format: formData.get("format") ?? "",
    matchName: formData.get("matchName") ?? "",
    password: formData.get("password") ?? "",
    teamAName: formData.get("teamAName") ?? "",
    teamBName: formData.get("teamBName") ?? "",
  });
}

const joinLobbySchema = z.object({
  password: passwordSchema,
});

export function validateJoinLobbyForm(formData: FormData) {
  return joinLobbySchema.safeParse({
    password: formData.get("password") ?? "",
  });
}
