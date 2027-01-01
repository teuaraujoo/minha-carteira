import type { OAuthProvider } from "../../../auth/domain/enums/auth.enums.js";

export interface UploadProfileImageInput {
    userId: string;
    image: ImageInput
}

export interface ImageInput {
    content: Buffer;
    contentType: string;
    size: number;
}

export interface UploadProfileImageResult {
    url: string;
    expiresAt: Date;
}

export interface UpdateUserProfileInput {
    userId: string;
    name?: string;
    phone?: string;
    allowFriendRequests?: boolean;
    allowGroupInvites?: boolean;
}

export interface UserProfileOutput {
    id: string;
    username: string;
    name: string;
    email: string;
    phone: string;
    role: string;
    capabilities: string[];
    status: string;
    allowFriendRequests: boolean;
    allowGroupInvites: boolean;
    hasPassword: boolean;
    authProviders: OAuthProvider[];
    createdAt: Date;
    updatedAt: Date;
    inactivatedAt: Date | null;
    profileImage: { url: string; expiresAt: Date } | null;
}
