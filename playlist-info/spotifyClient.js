/**
 * spotifyClient.js
 * Spotify Web API fetch wrappers — playlist data only.
 *
 * Audio features and audio analysis are no longer fetched from Spotify
 * (those endpoints were deprecated in 2024). Analysis is now handled by
 * the SoundNet API (see soundnetClient.js).
 *
 * Endpoints used:
 *   GET /playlists/{id}        — playlist metadata
 *   GET /playlists/{id}/items  — paginated track listing (preferred over deprecated /tracks)
 */

const BASE = "https://api.spotify.com/v1";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Core fetch helper with rate-limit backoff
// ---------------------------------------------------------------------------

/**
 * Fetch a Spotify API URL, retrying on HTTP 429 with exponential backoff.
 * @param {string} url
 * @param {string} accessToken
 * @param {object} [options]
 * @param {number} [attempt]
 * @returns {Promise<object>}
 */
export const spotifyFetch = async (url, accessToken, options = {}, attempt = 0) => {
  const MAX_RETRIES = 5;

  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (res.status === 429) {
    if (attempt >= MAX_RETRIES) {
      throw new Error(`Spotify rate limit exceeded after ${MAX_RETRIES} retries.`);
    }
    const retryAfter = parseInt(res.headers.get("Retry-After") ?? "1", 10);
    const delay = Math.max(retryAfter * 1000, Math.pow(2, attempt) * 1000);
    console.warn(`⏳ Spotify rate limited. Retrying in ${delay / 1000}s (attempt ${attempt + 1})…`);
    await sleep(delay);
    return spotifyFetch(url, accessToken, options, attempt + 1);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = body?.error?.message ?? res.statusText;
    throw new Error(`Spotify API error [${res.status}] ${url}: ${message}`);
  }

  return res.json();
};

// ---------------------------------------------------------------------------
// Playlist metadata
// ---------------------------------------------------------------------------

/**
 * Fetch basic playlist metadata (name, owner, track count).
 * @param {string} playlistId
 * @param {string} accessToken
 * @returns {Promise<object>}
 */
export const fetchPlaylistMeta = (playlistId, accessToken) =>
  spotifyFetch(
    `${BASE}/playlists/${encodeURIComponent(playlistId)}?fields=id,name,description,owner(display_name),tracks(total)`,
    accessToken
  );

// ---------------------------------------------------------------------------
// Playlist items — paginated
// ---------------------------------------------------------------------------

/**
 * Fetch all track items from a playlist, following Spotify's pagination.
 * Uses /playlists/{id}/items (not the deprecated /tracks endpoint).
 *
 * @param {string} playlistId
 * @param {string} accessToken
 * @returns {Promise<object[]>} - Raw playlist items.
 */
export const fetchAllPlaylistItems = async (playlistId, accessToken) => {
  const PAGE_SIZE = 100;
  const firstUrl =
    `${BASE}/playlists/${encodeURIComponent(playlistId)}/items` +
    `?limit=${PAGE_SIZE}&fields=next,items(track(id,name,duration_ms,artists(name),album(name)))`;

  const fetchPage = async (url, accumulated) => {
    const data = await spotifyFetch(url, accessToken);
    const all = [...accumulated, ...data.items];
    return data.next ? fetchPage(data.next, all) : all;
  };

  return fetchPage(firstUrl, []);
};