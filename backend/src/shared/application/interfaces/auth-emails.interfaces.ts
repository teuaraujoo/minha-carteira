export interface PasswordResetEmail {
    email: string;
    resetUrl: string;
}

export interface PasswordChangedEmail {
    email: string;
}

export interface AccountReactivationEmail {
    email: string;
    reactivationUrl: string;
}

export interface MfaCodeEmail {
    email: string;
    code: string;
    expiresInMinutes: number;
}

export interface FriendRequestEmail {
    email: string;
    recipientName: string;
    requesterName: string;
    requesterUsername: string;
    friendsUrl: string;
}

export interface AccountDeletedEmail {
    email: string;
    name: string;
}

export interface AccessInviteEmail {
    email: string;
    loginUrl: string;
    expiresInHours: number;
}