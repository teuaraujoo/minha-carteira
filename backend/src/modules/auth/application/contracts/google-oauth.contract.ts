export interface GoogleAuthorizationUrlParams {
  state: string;
  nonce: string;
  codeChallenge: string;
}

export interface GoogleExchangeCodeParams {
  code: string;
  codeVerifier: string;
  expectedNonce: string;
}

export interface GoogleOAuthUserProfile {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export interface GoogleOAuthClient {
  isConfigured(): boolean;
  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string;
  exchangeCodeAndVerifyIdToken(
    params: GoogleExchangeCodeParams,
  ): Promise<GoogleOAuthUserProfile>;
}
