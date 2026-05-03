/**
 * tokenStore.js
 * Lightweight file-based token persistence.
 * Tokens are stored in a local JSON file so that re-authentication is only
 * needed when the refresh token itself expires.
 *
 * ⚠️  For a real production app, use a secrets manager or OS keychain instead.
 */

import fs from "fs";
import path from "path";

const TOKEN_FILE = path.resolve(process.cwd(), ".spotify_tokens.json");

/**
 * Persist tokens to disk.
 * @param {{ access_token: string, refresh_token: string, expires_at: number }} tokens
 */
export const saveTokens = (tokens) => {
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(tokens, null, 2), { mode: 0o600 });
};

/**
 * Load tokens from disk.
 * @returns {{ access_token: string, refresh_token: string, expires_at: number } | null}
 */
export const loadTokens = () => {
  try {
    return JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8"));
  } catch {
    return null;
  }
};

/**
 * Determine whether the stored access token has expired (with a 60-second buffer).
 * @param {{ expires_at: number }} tokens
 * @returns {boolean}
 */
export const isExpired = ({ expires_at }) => Date.now() >= expires_at - 60_000;

/**
 * Compute an absolute expiry timestamp from `expires_in` seconds.
 * @param {number} expiresIn - seconds until expiry
 * @returns {number} - Unix ms timestamp
 */
export const expiresAt = (expiresIn) => Date.now() + expiresIn * 1000;
