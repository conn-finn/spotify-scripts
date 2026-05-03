/**
 * report.js
 * Pure formatting functions for rendering the SoundNet-based analysis results.
 */

import { formatDuration } from "./analysis.js";

/**
 * Format a 0–100 score with one decimal place.
 * @param {number|null} v
 * @returns {string}
 */
const score = (v) => (v === null ? "N/A" : `${v.toFixed(1)} / 100`);

/**
 * Render the aggregated playlist analysis as a formatted console report.
 * @param {object} meta     - Spotify playlist metadata.
 * @param {object} summary  - Output of aggregatePlaylist().
 * @param {number} skipped  - Number of tracks skipped (not found in SoundNet).
 */
export const printReport = (meta, summary, skipped) => {
  const { averages: avg, modal } = summary;
  const line = "─".repeat(60);
  const section = (title) => `\n${line}\n  ${title}\n${line}`;

  console.log(section("🎵  SPOTIFY PLAYLIST ANALYSIS  (via SoundNet)"));
  console.log(`  Playlist  : ${meta.name}`);
  console.log(`  Owner     : ${meta.owner?.display_name ?? "Unknown"}`);
  console.log(`  Analyzed  : ${summary.track_count} tracks${skipped > 0 ? ` (${skipped} not found in SoundNet)` : ""}`);

  console.log(section("🎚   AVERAGES"));
  console.log(`  Tempo          : ${avg.tempo?.toFixed(1) ?? "N/A"} BPM`);
  console.log(`  Duration       : ${formatDuration(avg.duration_sec)}`);
  console.log(`  Loudness       : ${avg.loudness_db?.toFixed(1) ?? "N/A"} dB`);
  console.log(`  Popularity     : ${score(avg.popularity)}`);
  console.log(`  Energy         : ${score(avg.energy)}`);
  console.log(`  Danceability   : ${score(avg.danceability)}`);
  console.log(`  Happiness      : ${score(avg.happiness)}`);
  console.log(`  Acousticness   : ${score(avg.acousticness)}`);
  console.log(`  Instrumentalness: ${score(avg.instrumentalness)}`);
  console.log(`  Liveness       : ${score(avg.liveness)}`);
  console.log(`  Speechiness    : ${score(avg.speechiness)}`);

  console.log(section("🎹   MOST COMMON  (categorical fields)"));
  console.log(`  Key            : ${modal.key ?? "N/A"}`);
  console.log(`  Mode           : ${modal.mode ?? "N/A"}`);
  console.log(`  Camelot        : ${modal.camelot ?? "N/A"}`);

  console.log(`\n${line}`);
  console.log("  Powered by Spotify · Track analysis by SoundNet");
  console.log(`${line}\n`);
};