/**
 * analysis.js
 * Pure functions for aggregating SoundNet track analysis data.
 *
 * SoundNet field reference:
 *   key          string  e.g. "C", "F#", "Ab"
 *   mode         string  "major" | "minor"
 *   camelot      string  e.g. "8B"
 *   tempo        number  BPM (integer)
 *   duration     string  "m:ss"
 *   popularity   number  0–100
 *   energy       number  0–100
 *   danceability number  0–100
 *   happiness    number  0–100
 *   acousticness number  0–100
 *   instrumentalness number 0–100
 *   liveness     number  0–100
 *   speechiness  number  0–100
 *   loudness     string  e.g. "-5 dB"
 */

// ---------------------------------------------------------------------------
// Data cleaning
// ---------------------------------------------------------------------------

/**
 * Filter playlist items down to actual playable tracks (no episodes, no nulls).
 * @param {object[]} items - Raw items from /playlists/{id}/items
 * @returns {object[]}
 */
export const extractTracks = (items) =>
  items
    .map((item) => item?.track)
    .filter((track) => track != null && typeof track.id === "string");

/**
 * Zip tracks with their SoundNet analysis records.
 * Drops entries where the API returned null (track not found).
 *
 * @param {object[]} tracks
 * @param {Array<object|null>} analyses - Same length & order as tracks.
 * @returns {Array<{ track: object, analysis: object }>}
 */
export const mergeTrackData = (tracks, analyses) =>
  tracks
    .map((track, i) => ({ track, analysis: analyses[i] ?? null }))
    .filter(({ analysis }) => analysis !== null);

// ---------------------------------------------------------------------------
// Numeric helpers
// ---------------------------------------------------------------------------

/** Arithmetic mean of a number array. Returns null for empty arrays. */
export const mean = (values) =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

/** Round to `decimals` decimal places. Passes null through. */
export const round = (value, decimals = 2) =>
  value === null ? null : Math.round(value * 10 ** decimals) / 10 ** decimals;

/** Pluck a numeric field, dropping nulls/undefineds. */
export const pluck = (records, field) =>
  records.map((r) => r[field]).filter((v) => typeof v === "number");

/**
 * Find the most frequently occurring value in an array.
 * @param {any[]} arr
 * @returns {any|null}
 */
export const mode = (arr) => {
  if (arr.length === 0) return null;
  const freq = arr.reduce((acc, v) => ({ ...acc, [v]: (acc[v] ?? 0) + 1 }), {});
  return Object.entries(freq).sort(([, a], [, b]) => b - a)[0][0];
};

// ---------------------------------------------------------------------------
// SoundNet field parsers
// ---------------------------------------------------------------------------

/**
 * Parse SoundNet's loudness string ("-5 dB") to a float (-5).
 * @param {string|null} str
 * @returns {number|null}
 */
export const parseLoudness = (str) => {
  if (typeof str !== "string") return null;
  const n = parseFloat(str);
  return isNaN(n) ? null : n;
};

/**
 * Parse SoundNet's duration string ("3:45") to total seconds.
 * @param {string|null} str
 * @returns {number|null}
 */
export const parseDuration = (str) => {
  if (typeof str !== "string") return null;
  const [min, sec] = str.split(":").map(Number);
  if (isNaN(min) || isNaN(sec)) return null;
  return min * 60 + sec;
};

/**
 * Format a total-seconds value back to "m:ss".
 * @param {number|null} totalSec
 * @returns {string}
 */
export const formatDuration = (totalSec) => {
  if (totalSec === null) return "N/A";
  const min = Math.floor(totalSec / 60);
  const sec = Math.round(totalSec % 60);
  return `${min}:${String(sec).padStart(2, "0")}`;
};

// ---------------------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------------------

/** Continuous numeric fields returned by SoundNet (all 0–100 except tempo). */
const NUMERIC_FIELDS = [
  "tempo",
  "popularity",
  "energy",
  "danceability",
  "happiness",
  "acousticness",
  "instrumentalness",
  "liveness",
  "speechiness",
];

/**
 * Compute per-field averages across all analysis records.
 * @param {object[]} analyses - SoundNet analysis records.
 * @returns {object}
 */
export const averageNumericFields = (analyses) =>
  Object.fromEntries(
    NUMERIC_FIELDS.map((field) => [field, round(mean(pluck(analyses, field)))])
  );

/**
 * Compute average loudness (parsed from string).
 * @param {object[]} analyses
 * @returns {number|null}
 */
export const averageLoudness = (analyses) =>
  round(mean(analyses.map((a) => parseLoudness(a.loudness)).filter((v) => v !== null)));

/**
 * Compute average duration in seconds (parsed from "m:ss" string).
 * @param {object[]} analyses
 * @returns {number|null}
 */
export const averageDurationSec = (analyses) =>
  round(mean(analyses.map((a) => parseDuration(a.duration)).filter((v) => v !== null)), 0);

/**
 * Find the modal (most common) key, mode, and camelot code.
 * These are categorical — averaging doesn't make musical sense.
 * @param {object[]} analyses
 * @returns {{ key: string|null, mode: string|null, camelot: string|null }}
 */
export const modalCategoricalFields = (analyses) => ({
  key: mode(analyses.map((a) => a.key).filter(Boolean)),
  mode: mode(analyses.map((a) => a.mode).filter(Boolean)),
  camelot: mode(analyses.map((a) => a.camelot).filter(Boolean)),
});

/**
 * Top-level aggregation: produce the full summary for a playlist.
 * @param {Array<{ track: object, analysis: object }>} mergedData
 * @returns {object}
 */
export const aggregatePlaylist = (mergedData) => {
  const analyses = mergedData.map((r) => r.analysis);

  return {
    track_count: mergedData.length,
    averages: {
      ...averageNumericFields(analyses),
      loudness_db: averageLoudness(analyses),
      duration_sec: averageDurationSec(analyses),
    },
    modal: modalCategoricalFields(analyses),
  };
};