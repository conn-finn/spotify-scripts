/**
 * index.js
 * Entry point for the Spotify Playlist Analyzer.
 *
 * Pipeline:
 *   1. Load/refresh Spotify tokens (PKCE auth if needed).
 *   2. Fetch playlist metadata + all track items via Spotify.
 *   3. Fetch audio analysis for each track via SoundNet (RapidAPI).
 *   4. Merge, aggregate, and print report.
 *   5. Write summary JSON to disk for use by generateSunoPrompt.js.
 *
 * Usage:
 *   cp .env.example .env   # fill in your credentials
 *   npm install
 *   node src/index.js
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { launchPkceFlow } from "./authServer.js";
import { exchangeCodeForTokens, refreshAccessToken } from "./pkce.js";
import { fetchPlaylistMeta, fetchAllPlaylistItems } from "./spotifyClient.js";
import { fetchAnalysesForTracks } from "./soundnetClient.js";
import { extractTracks, mergeTrackData, aggregatePlaylist } from "./analysis.js";
import { printReport } from "./report.js";
import { saveTokens, loadTokens, isExpired, expiresAt } from "./tokenStore.js";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const getConfig = () => {
  const required = [
    "SPOTIFY_CLIENT_ID",
    "SPOTIFY_REDIRECT_URI",
    "PLAYLIST_ID",
    "RAPIDAPI_KEY",
  ];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}\nCopy .env.example to .env and fill in your values.`
    );
  }

  return {
    clientId: process.env.SPOTIFY_CLIENT_ID,
    redirectUri: process.env.SPOTIFY_REDIRECT_URI,
    port: parseInt(process.env.AUTH_SERVER_PORT ?? "8888", 10),
    playlistId: process.env.PLAYLIST_ID,
    rapidApiKey: process.env.RAPIDAPI_KEY,
  };
};

// ---------------------------------------------------------------------------
// Token management
// ---------------------------------------------------------------------------

const getValidAccessToken = async ({ clientId, redirectUri, port }) => {
  const stored = loadTokens();

  if (stored && !isExpired(stored)) {
    console.log("✅ Using cached Spotify access token.");
    return stored.access_token;
  }

  if (stored?.refresh_token) {
    console.log("🔄 Access token expired. Refreshing…");
    try {
      const refreshed = await refreshAccessToken({ clientId, refreshToken: stored.refresh_token });
      const tokens = {
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token ?? stored.refresh_token,
        expires_at: expiresAt(refreshed.expires_in),
      };
      saveTokens(tokens);
      console.log("✅ Token refreshed.");
      return tokens.access_token;
    } catch (err) {
      console.warn(`⚠️  Refresh failed (${err.message}). Re-authenticating…`);
    }
  }

  const { code, codeVerifier } = await launchPkceFlow({ clientId, redirectUri, port });
  const tokenResponse = await exchangeCodeForTokens({ clientId, code, redirectUri, codeVerifier });
  const tokens = {
    access_token: tokenResponse.access_token,
    refresh_token: tokenResponse.refresh_token,
    expires_at: expiresAt(tokenResponse.expires_in),
  };
  saveTokens(tokens);
  console.log("✅ Authenticated and tokens saved.");
  return tokens.access_token;
};

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------

const SUMMARY_PATH = path.resolve(process.cwd(), "playlist-summary.json");

const main = async () => {
  const config = getConfig();
  const { playlistId, rapidApiKey } = config;

  // 1. Spotify auth
  const accessToken = await getValidAccessToken(config);

  // 2. Playlist metadata
  console.log(`\n📋 Fetching playlist metadata for ID: ${playlistId}…`);
  const meta = await fetchPlaylistMeta(playlistId, accessToken);
  console.log(`   Found: "${meta.name}" (${meta.tracks.total} tracks)`);

  // 3. All playlist items (paginated via Spotify)
  console.log("📥 Fetching all playlist tracks from Spotify…");
  const rawItems = await fetchAllPlaylistItems(playlistId, accessToken);
  const tracks = extractTracks(rawItems);
  console.log(`   ${tracks.length} playable tracks extracted (${rawItems.length - tracks.length} skipped).`);

  if (tracks.length === 0) {
    console.error("❌ No playable tracks found in this playlist.");
    process.exit(1);
  }

  // 4. Audio analysis via SoundNet
  console.log("🔬 Fetching audio analysis from SoundNet…");
  const analyses = await fetchAnalysesForTracks(tracks, rapidApiKey);
  const found = analyses.filter(Boolean).length;
  console.log(`   Received analysis for ${found} / ${tracks.length} tracks.`);

  // 5. Merge & aggregate
  const mergedData = mergeTrackData(tracks, analyses);
  const summary = aggregatePlaylist(mergedData);
  const skipped = tracks.length - mergedData.length;

  // 6. Print report
  printReport(meta, summary, skipped);

  // 7. Write summary JSON for generateSunoPrompt.js
  const output = { meta: { name: meta.name, owner: meta.owner?.display_name }, summary };
  fs.writeFileSync(SUMMARY_PATH, JSON.stringify(output, null, 2));
  console.log(`💾 Summary saved to ${SUMMARY_PATH}`);
  console.log(`   Run "node src/generateSunoPrompt.js" to create a Suno prompt.\n`);
};

main().catch((err) => {
  console.error("\n❌ Fatal error:", err.message);
  process.exit(1);
});