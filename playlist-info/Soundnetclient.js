/**
 * soundnetClient.js
 * Pure fetch wrappers for the SoundNet Track Analysis API on RapidAPI.
 * https://rapidapi.com/soundnet-soundnet-default/api/track-analysis
 *
 * Authentication: x-rapidapi-key header (no OAuth required).
 * Endpoint: GET /pktx/rapid?song=<title>&artist=<artist>
 *
 * Rate limits: handled via exponential backoff on HTTP 429.
 */

const BASE_URL = "https://track-analysis.p.rapidapi.com/pktx/analysis";
const RAPIDAPI_HOST = "track-analysis.p.rapidapi.com";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Core fetch helper
// ---------------------------------------------------------------------------

/**
 * Fetch a single track analysis from the SoundNet API.
 * Retries with exponential backoff on HTTP 429.
 *
 * @param {string} song       - Track title.
 * @param {string} artist     - Artist name (optional but improves accuracy).
 * @param {string} apiKey     - RapidAPI key.
 * @param {number} [attempt]  - Internal retry counter.
 * @returns {Promise<object|null>} - Parsed response, or null if track not found.
 */
const fetchTrackAnalysis = async (song, artist, apiKey, attempt = 0) => {
  const MAX_RETRIES = 5;

  const params = new URLSearchParams({ song });
  if (artist) params.set("artist", artist);

  const res = await fetch(`${BASE_URL}?${params}`, {
    method: "GET",
    headers: {
      "x-rapidapi-key": apiKey,
      "x-rapidapi-host": RAPIDAPI_HOST,
      "Content-Type": "application/json"
    },
  });

  if (res.status === 429) {
    if (attempt >= MAX_RETRIES) {
      throw new Error(`SoundNet rate limit exceeded after ${MAX_RETRIES} retries.`);
    }
    const retryAfter = parseInt(res.headers.get("Retry-After") ?? "1", 10);
    const delay = Math.max(retryAfter * 1000, Math.pow(2, attempt) * 1000);
    console.warn(`⏳ SoundNet rate limited. Retrying in ${delay / 1000}s (attempt ${attempt + 1})…`);
    await sleep(delay);
    return fetchTrackAnalysis(song, artist, apiKey, attempt + 1);
  }

  if (res.status === 404) return null; // Track not found — caller will filter.

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      `SoundNet API error [${res.status}] for "${song}": ${body?.message ?? res.statusText}`
    );
  }

  return res.json();
};

// ---------------------------------------------------------------------------
// Batch fetcher with concurrency control
// ---------------------------------------------------------------------------

/**
 * Fetch analysis for an array of track objects concurrently (up to `concurrency`
 * in-flight at a time) with a small polite delay between batches.
 *
 * @param {Array<{ name: string, artists: Array<{ name: string }> }>} tracks
 * @param {string} apiKey
 * @param {number} [concurrency=5]
 * @returns {Promise<Array<object|null>>} - One result per track (null = not found).
 */
export const fetchAnalysesForTracks = async (tracks, apiKey, concurrency = 5) => {
  const results = [];

  for (let i = 0; i < tracks.length; i += concurrency) {
    const batch = tracks.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((track) => {
        const song = track.name;
        const artist = track.artists?.[0]?.name ?? "";
        return fetchTrackAnalysis(song, artist, apiKey);
      })
    );
    results.push(...batchResults);

    // Polite delay between batches (skip after the last one).
    if (i + concurrency < tracks.length) await sleep(150);
  }

  return results;
};