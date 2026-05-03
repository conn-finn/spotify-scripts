/**
 * generateSunoPrompt.js
 * Reads the playlist-summary.json produced by index.js and generates a
 * complete, ready-to-paste Suno prompt (Style field + Lyrics scaffold).
 *
 * The prompt is built in two stages:
 *   1. A deterministic pass maps every numeric attribute to Suno vocabulary
 *      using pure functions from sunoMapping.js.
 *   2. Claude (claude-sonnet-4-20250514 via the Anthropic API) receives the
 *      structured attribute summary and the deterministically-built style
 *      string, then crafts a polished Style field, a creative song concept,
 *      and a full lyric scaffold with correct Suno metatags.
 *
 * Output: printed to stdout AND written to suno-prompt.txt
 *
 * Usage:
 *   node src/generateSunoPrompt.js [path/to/playlist-summary.json]
 *
 * Environment variables required:
 *   ANTHROPIC_API_KEY  — your Anthropic API key
 */

import "dotenv/config";
import fs from "fs";
import path from "path";

import {
  tempoDescriptor,
  energyDescriptor,
  danceabilityDescriptors,
  moodDescriptor,
  acousticnessDescriptors,
  vocalDescriptor,
  speechinessDescriptor,
  livenessDescriptor,
  loudnessDescriptor,
  harmonicMood,
  durationHint,
  camelotNote,
} from "./sunoMapping.js";

// ---------------------------------------------------------------------------
// Load summary JSON
// ---------------------------------------------------------------------------

const DEFAULT_SUMMARY_PATH = path.resolve(process.cwd(), "playlist-info/playlist-summary.json");

/**
 * Load and validate the playlist summary written by index.js.
 * @param {string} filePath
 * @returns {{ meta: object, summary: object }}
 */
const loadSummary = (filePath) => {
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Summary file not found: ${filePath}\nRun "node src/index.js" first to generate it.`
    );
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
};

// ---------------------------------------------------------------------------
// Deterministic attribute → Suno vocabulary pass
// ---------------------------------------------------------------------------

/**
 * Convert the numeric summary into a structured object of Suno descriptors.
 * Pure function — no I/O.
 *
 * @param {object} summary  Output of aggregatePlaylist()
 * @returns {object}        Structured Suno-vocabulary descriptors
 */
const buildDescriptors = (summary) => {
  const { averages: avg, modal } = summary;

  const tempo      = tempoDescriptor(avg.tempo);
  const energy     = energyDescriptor(avg.energy);
  const dance      = danceabilityDescriptors(avg.danceability);
  const mood       = moodDescriptor(avg.happiness);
  const acoustic   = acousticnessDescriptors(avg.acousticness);
  const vocal      = vocalDescriptor(avg.instrumentalness);
  const speech     = speechinessDescriptor(avg.speechiness);
  const live       = livenessDescriptor(avg.liveness);
  const loudness   = loudnessDescriptor(avg.loudness_db);
  const harmonic   = harmonicMood(modal.key, modal.mode);
  const duration   = durationHint(avg.duration_sec);
  const camelot    = camelotNote(modal.camelot);

  return {
    tempo,
    energy,
    dance,
    mood,
    acoustic,
    vocal,
    speech,
    live,
    loudness,
    harmonic,
    duration,
    camelot,
    raw: {
      bpm:              avg.tempo,
      energy:           avg.energy,
      danceability:     avg.danceability,
      happiness:        avg.happiness,
      acousticness:     avg.acousticness,
      instrumentalness: avg.instrumentalness,
      speechiness:      avg.speechiness,
      liveness:         avg.liveness,
      loudness_db:      avg.loudness_db,
      popularity:       avg.popularity,
      key:              modal.key,
      mode:             modal.mode,
      camelot:          modal.camelot,
      duration_sec:     avg.duration_sec,
    },
  };
};

// ---------------------------------------------------------------------------
// Claude API call
// ---------------------------------------------------------------------------

/**
 * Call claude-sonnet-4-20250514 to produce the final polished Suno prompt.
 *
 * @param {string} playlistName
 * @param {object} descriptors   Output of buildDescriptors()
 * @returns {Promise<string>}    The full Suno prompt text
 */
const callClaude = async (playlistName, descriptors) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it to your .env file."
    );
  }

  // Build a compact but information-rich context block for Claude.
  const attributeBlock = `
PLAYLIST: "${playlistName}"

NUMERIC AVERAGES (from SoundNet analysis):
  Tempo:            ${descriptors.raw.bpm?.toFixed(1) ?? "N/A"} BPM  → ${descriptors.tempo.label}
  Energy:           ${descriptors.raw.energy?.toFixed(1) ?? "N/A"} / 100  → ${descriptors.energy.label}
  Danceability:     ${descriptors.raw.danceability?.toFixed(1) ?? "N/A"} / 100
  Happiness/Valence:${descriptors.raw.happiness?.toFixed(1) ?? "N/A"} / 100  → ${descriptors.mood.primary}
  Acousticness:     ${descriptors.raw.acousticness?.toFixed(1) ?? "N/A"} / 100
  Instrumentalness: ${descriptors.raw.instrumentalness?.toFixed(1) ?? "N/A"} / 100
  Speechiness:      ${descriptors.raw.speechiness?.toFixed(1) ?? "N/A"} / 100
  Liveness:         ${descriptors.raw.liveness?.toFixed(1) ?? "N/A"} / 100
  Loudness:         ${descriptors.raw.loudness_db?.toFixed(1) ?? "N/A"} dB
  Popularity:       ${descriptors.raw.popularity?.toFixed(1) ?? "N/A"} / 100

MODAL (most common) VALUES:
  Key:              ${descriptors.raw.key ?? "Unknown"}
  Mode:             ${descriptors.raw.mode ?? "Unknown"}
  Camelot:          ${descriptors.raw.camelot ?? "Unknown"}  ${descriptors.camelot}

DERIVED SUNO VOCABULARY:
  Tempo tag:        ${descriptors.tempo.tag}
  Energy:           ${descriptors.energy.label} | production: ${descriptors.energy.production.join(", ") || "standard"}
  Groove:           ${descriptors.dance.join(", ") || "neutral"}
  Mood:             ${descriptors.mood.primary} | also: ${descriptors.mood.secondary.join(", ") || "—"}
  Texture:          ${descriptors.acoustic.join(", ") || "neutral"}
  Vocal presence:   ${descriptors.vocal.isInstrumental ? "INSTRUMENTAL (no vocals)" : descriptors.vocal.vocalStyle}
  Vocal delivery:   ${descriptors.speech || "melodic singing"}
  Ambience:         ${descriptors.live || "studio recording"}
  Mix character:    ${descriptors.loudness || "standard mix"}
  Harmonic color:   ${descriptors.harmonic || "neutral tonality"}
  Length hint:      ${descriptors.duration || "standard length"}
`.trim();

  const systemPrompt = `You are an expert music producer and AI prompt engineer who specialises in writing Suno AI prompts.

Your task is to take a structured analysis of a Spotify playlist's average audio attributes and produce a complete, professional Suno prompt that will generate an ORIGINAL song capturing the sonic DNA of that playlist.

Suno prompt structure you must follow:

═══════════════════════════════════════
STYLE FIELD  (≤ 120 characters — this is a hard limit Suno enforces)
═══════════════════════════════════════
A dense comma-separated string of: genre(s), sub-genre, mood adjectives, instrumentation, vocal style, production style, and the BPM tag.
Do NOT include section names or lyric instructions here.

═══════════════════════════════════════
SONG CONCEPT  (2–3 sentences)
═══════════════════════════════════════
A short creative brief — what the song is "about" emotionally/thematically, inspired by the playlist's sonic character.

═══════════════════════════════════════
LYRICS SCAFFOLD  (use Suno metatags)
═══════════════════════════════════════
Structure: [Intro] → [Verse 1] → [Pre-Chorus] (optional) → [Chorus] → [Verse 2] → [Chorus] → [Bridge] → [Final Chorus] → [Outro]
Rules:
- Section headers in square brackets: [Verse 1], [Chorus], [Bridge], etc.
- Inline production cues after the section header in square brackets: [Verse 1][moody, sparse guitar]
- Write actual placeholder lyrics (not lorem ipsum) that match the song concept and the emotional tone derived from the attributes.
- If the song is instrumental (instrumentalness ≥ 70), write [Instrumental] sections with production direction only, no lyric lines.
- Keep chorus lyrics tight and repeatable — 4–6 lines max.
- Use (ad-libs in parentheses) for background vocal accents where appropriate.

IMPORTANT RULES:
- Style field MUST be ≤ 120 characters. Count carefully.
- Never suggest copyrighted song names or artists as influences in the prompt text.
- Ground every decision in the actual attribute values provided — don't invent a genre or mood that contradicts the data.
- Output ONLY the prompt. No meta-commentary, no preamble, no "Here is your prompt:".

Output format (use these exact section dividers):
---STYLE---
<style field text>
---CONCEPT---
<concept text>
---LYRICS---
<lyrics scaffold>
---END---`;

  const userMessage = `Generate a complete Suno prompt for a new original song based on this playlist analysis:\n\n${attributeBlock}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1500,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(
      `Anthropic API error [${response.status}]: ${err?.error?.message ?? response.statusText}`
    );
  }

  const data = await response.json();
  const text = data.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");

  return text.trim();
};

// ---------------------------------------------------------------------------
// Parse Claude's structured output
// ---------------------------------------------------------------------------

/**
 * Parse the ---SECTION--- delimited output from Claude into named parts.
 * Falls back gracefully if delimiters are missing.
 *
 * @param {string} raw  Raw text from Claude
 * @returns {{ style: string, concept: string, lyrics: string }}
 */
const parseClaudeOutput = (raw) => {
  const extract = (from, to) => {
    const start = raw.indexOf(from);
    const end   = raw.indexOf(to);
    if (start === -1) return "";
    const slice = end === -1 ? raw.slice(start + from.length) : raw.slice(start + from.length, end);
    return slice.trim();
  };

  return {
    style:   extract("---STYLE---",   "---CONCEPT---"),
    concept: extract("---CONCEPT---", "---LYRICS---"),
    lyrics:  extract("---LYRICS---",  "---END---"),
  };
};

// ---------------------------------------------------------------------------
// Format final output
// ---------------------------------------------------------------------------

/**
 * Render the parsed prompt parts into a human-readable console output
 * and a clean copy-paste file.
 *
 * @param {object} parsed   { style, concept, lyrics }
 * @param {object} descriptors
 * @param {string} playlistName
 * @returns {string}  Full formatted output string
 */
const formatOutput = (parsed, descriptors, playlistName) => {
  const line = "═".repeat(64);
  const thin = "─".repeat(64);

  const styleCharCount = parsed.style.length;
  const styleWarning = styleCharCount > 120
    ? `  ⚠️  WARNING: Style field is ${styleCharCount} chars — Suno limit is ~120. Consider trimming.\n`
    : `  ✅ Style field length: ${styleCharCount} / 120 chars\n`;

  return [
    "",
    line,
    "  🎵  SUNO PROMPT GENERATOR",
    `  Based on playlist: "${playlistName}"`,
    line,
    "",
    "┌─ STEP 1 — PASTE INTO SUNO'S \"STYLE\" FIELD ─────────────────",
    "│",
    ...parsed.style.split("\n").map((l) => `│  ${l}`),
    "│",
    styleWarning.trimEnd(),
    "└─────────────────────────────────────────────────────────────",
    "",
    thin,
    "  🎨  SONG CONCEPT",
    thin,
    parsed.concept,
    "",
    thin,
    "  📝  STEP 2 — PASTE INTO SUNO'S \"LYRICS\" FIELD",
    thin,
    parsed.lyrics,
    "",
    line,
    "  📊  ATTRIBUTE SNAPSHOT (what drove this prompt)",
    line,
    `  Tempo        : ${descriptors.raw.bpm?.toFixed(0) ?? "N/A"} BPM  (${descriptors.tempo.label})`,
    `  Energy       : ${descriptors.raw.energy?.toFixed(0) ?? "N/A"} / 100`,
    `  Danceability : ${descriptors.raw.danceability?.toFixed(0) ?? "N/A"} / 100`,
    `  Happiness    : ${descriptors.raw.happiness?.toFixed(0) ?? "N/A"} / 100`,
    `  Acousticness : ${descriptors.raw.acousticness?.toFixed(0) ?? "N/A"} / 100`,
    `  Loudness     : ${descriptors.raw.loudness_db?.toFixed(1) ?? "N/A"} dB`,
    `  Key / Mode   : ${descriptors.raw.key ?? "?"} ${descriptors.raw.mode ?? "?"} (Camelot: ${descriptors.raw.camelot ?? "?"})`,
    line,
    "",
  ].join("\n");
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const OUTPUT_PATH = path.resolve(process.cwd(), "suno-prompt.txt");

const main = async () => {
  const summaryPath = process.argv[2] ?? DEFAULT_SUMMARY_PATH;

  console.log(`\n📂 Loading playlist summary from ${summaryPath}…`);
  const { meta, summary } = loadSummary(summaryPath);

  console.log("🎛️  Mapping audio attributes to Suno vocabulary…");
  const descriptors = buildDescriptors(summary);

  console.log("🤖 Generating prompt with Claude…");
  const rawClaudeOutput = await callClaude(meta.name, descriptors);

  const parsed = parseClaudeOutput(rawClaudeOutput);
  const output = formatOutput(parsed, descriptors, meta.name);

  // Print to terminal
  console.log(output);

  // Write clean copy-paste file
  const fileContent = [
    `SUNO PROMPT — generated from playlist: "${meta.name}"`,
    "",
    "── STYLE FIELD (paste into Suno's Style input) ──────────────────",
    parsed.style,
    "",
    "── LYRICS FIELD (paste into Suno's Lyrics input) ────────────────",
    parsed.lyrics,
    "",
    `Generated: ${new Date().toISOString()}`,
  ].join("\n");

  fs.writeFileSync(OUTPUT_PATH, fileContent);
  console.log(`💾 Clean prompt saved to ${OUTPUT_PATH}\n`);
};

main().catch((err) => {
  console.error("\n❌ Fatal error:", err.message);
  process.exit(1);
});