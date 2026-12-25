import type {
  AccessInviteEmail,
  AccountDeletedEmail,
  AccountReactivationEmail,
  FriendRequestEmail,
  MfaCodeEmail,
  PasswordChangedEmail,
  PasswordResetEmail,
} from "../interfaces/auth-emails.interfaces.js";

export interface EmailProvider {
    sendPasswordReset(input: PasswordResetEmail): Promise<void>;
    sendPasswordChanged(input: PasswordChangedEmail): Promise<void>;
    sendAccountReactivation(input: AccountReactivationEmail): Promise<void>;
    sendMfaCode(input: MfaCodeEmail): Promise<void>;
    sendFriendRequest(input: FriendRequestEmail): Promise<void>;
    sendAccountDeleted(input: AccountDeletedEmail): Promise<void>;
    sendAccessInvite(input: AccessInviteEmail): Promise<void>;
}
