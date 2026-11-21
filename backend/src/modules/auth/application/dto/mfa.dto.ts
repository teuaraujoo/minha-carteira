import type { RequestMetadata } from "../../domain/interfaces/auth.interfaces.js";

export interface RequestMfaInput {
  email: string;
  challengeId?: string | undefined;
  metadata: RequestMetadata;
}

export interface RequestMfaOutput {
  sent: true;
  challengeId: string;
  nextAttemptAt: Date;
}

export interface IdentifyEmailInput {
  email: string;
  metadata: RequestMetadata;
}

export type IdentifyEmailOutput =
  | { isRegistered: true }
  | ({ isRegistered: false } & RequestMfaOutput);

export interface OnboardingStatusOutput {
  active: boolean;
  email?: string | undefined;
  clearCookie?: boolean | undefined;
}

export interface ValidateMfaInput {
  challengeId: string;
  code: string;
  metadata: RequestMetadata;
}

export interface ValidateMfaOutput {
  accessToken: string;
  refreshToken?: string | undefined;
  isRegistered: boolean;
}

export interface ValidateMfaPublicOutput {
  accessToken: string;
  isRegistered: boolean;
}

export function mapRequestMfaOutput(output: RequestMfaOutput): { sent: true; challengeId: string; nextAttemptAt: string } {
  return {
    sent: output.sent,
    challengeId: output.challengeId,
    nextAttemptAt: output.nextAttemptAt.toISOString(),
  };
}

export function mapIdentifyEmailOutput(
  output: IdentifyEmailOutput,
): { isRegistered: true } | { isRegistered: false; sent: true; challengeId: string; nextAttemptAt: string } {
  if (output.isRegistered) {
    return { isRegistered: true };
  }
  return {
    isRegistered: false,
    ...mapRequestMfaOutput(output),
  };
}

export function mapValidateMfaOutput(output: ValidateMfaOutput): ValidateMfaPublicOutput {
  return {
    accessToken: output.accessToken,
    isRegistered: output.isRegistered,
  };
}
