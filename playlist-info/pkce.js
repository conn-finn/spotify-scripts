/**
 * pkce.js
 * Pure functions implementing the Authorization Code with PKCE flow.
 * Reference: https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
 *
 * No side-effects; every function returns a new value.
 */

import crypto from "crypto";

// ---------------------------------------------------------------------------
// Code verifier & challenge
// ---------------------------------------------------------------------------

/**
 * Generate a cryptographically random code verifier (43–128 chars, URL-safe).
 * @returns {string}
 */
export const generateCodeVerifier = () =>
  crypto.randomBytes(64).toString("base64url").slice(0, 128);

/**
 * Derive the S256 code challenge from a verifier.
 * @param {string} verifier
 * @returns {string}
 */
export const deriveCodeChallenge = (verifier) =>
  crypto.createHash("sha256").update(verifier).digest("base64url");

// ---------------------------------------------------------------------------
// Authorization URL
// ---------------------------------------------------------------------------

/**
 * Build the Spotify authorization URL.
 * Requests the minimum scopes required to read a playlist and its audio data.
 *
 * Scopes used:
 *   playlist-read-private  — read private playlists owned by the user
 *   playlist-read-collaborative — read collaborative playlists
 *
 * Audio features and audio analysis are public catalog data that only require
 * a valid access token (no special scope beyond basic auth).
 *
 * @param {{ clientId: string, redirectUri: string, codeChallenge: string, state: string }} params
 * @returns {string}
 */
export const buildAuthUrl = ({ clientId, redirectUri, codeChallenge, state }) => {
  const base = "https://accounts.spotify.com/authorize";
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: codeChallenge,
    state,
    scope: "playlist-read-private playlist-read-collaborative",
  });
  return `${base}?${params}`;
};

/**
 * Generate a random state string for CSRF protection.
 * @returns {string}
 */
export const generateState = () => crypto.randomBytes(16).toString("hex");

// ---------------------------------------------------------------------------
// Token exchange & refresh
// ---------------------------------------------------------------------------

const TOKEN_ENDPOINT = "https://accounts.spotify.com/api/token";

/**
 * Exchange an authorization code for tokens.
 * @param {{ clientId: string, code: string, redirectUri: string, codeVerifier: string }} params
 * @returns {Promise<{ access_token: string, refresh_token: string, expires_in: number }>}
 */
export const exchangeCodeForTokens = async ({
  clientId,
  code,
  redirectUri,
  codeVerifier,
}) => {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier,
  });

  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      `Token exchange failed [${res.status}]: ${err.error_description ?? err.error ?? res.statusText}`
    );
  }

  return res.json();
};

/**
 * Refresh an expired access token using the refresh token.
 * @param {{ clientId: string, refreshToken: string }} params
 * @returns {Promise<{ access_token: string, refresh_token?: string, expires_in: number }>}
 */
export const refreshAccessToken = async ({ clientId, refreshToken }) => {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
  });

  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      `Token refresh failed [${res.status}]: ${err.error_description ?? err.error ?? res.statusText}`
    );
  }

  return res.json();
};
