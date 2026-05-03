/**
 * sunoMapping.js
 * Pure functions that translate numeric audio attributes into Suno-compatible
 * vocabulary: genre descriptors, mood words, tempo labels, production tags, etc.
 *
 * All functions are side-effect free: value in → string/array out.
 *
 * Suno prompt anatomy (two separate fields):
 *   Style field (~120 chars) — genre, mood, instrumentation, production style
 *   Lyrics field            — [Section] metatags + lyric text
 *
 * References:
 *   https://jackrighteous.com/en-us/pages/suno-ai-meta-tags-guide
 *   https://openmusicprompt.com/blog/suno-ai-metatags-guide
 *   https://stokemctoke.com/the-complete-suno-ai-meta-tags-guide/
 */

// ---------------------------------------------------------------------------
// Tempo → label + BPM tag
// ---------------------------------------------------------------------------

/**
 * Map a BPM value to a human tempo label and Suno BPM tag.
 * @param {number|null} bpm
 * @returns {{ label: string, tag: string }}
 */
export const tempoDescriptor = (bpm) => {
  if (bpm === null) return { label: "moderate tempo", tag: "" };
  if (bpm < 60)  return { label: "very slow, dirge-like",      tag: `${Math.round(bpm)} BPM` };
  if (bpm < 80)  return { label: "slow, relaxed",              tag: `${Math.round(bpm)} BPM` };
  if (bpm < 100) return { label: "mid-tempo, laid-back",       tag: `${Math.round(bpm)} BPM` };
  if (bpm < 120) return { label: "moderate, driving",          tag: `${Math.round(bpm)} BPM` };
  if (bpm < 140) return { label: "upbeat, energetic",          tag: `${Math.round(bpm)} BPM` };
  if (bpm < 160) return { label: "fast, intense",              tag: `${Math.round(bpm)} BPM` };
  return               { label: "very fast, frenetic",         tag: `${Math.round(bpm)} BPM` };
};

// ---------------------------------------------------------------------------
// Energy → production intensity + dynamics
// ---------------------------------------------------------------------------

/**
 * @param {number|null} energy 0–100
 * @returns {{ label: string, production: string[] }}
 */
export const energyDescriptor = (energy) => {
  if (energy === null) return { label: "moderate energy", production: [] };
  if (energy < 20) return { label: "hushed, ambient",        production: ["sparse arrangement", "soft dynamics"] };
  if (energy < 40) return { label: "gentle, subdued",        production: ["light percussion", "airy mix"] };
  if (energy < 60) return { label: "balanced, mid-energy",   production: ["steady rhythm section", "clear mix"] };
  if (energy < 80) return { label: "driving, powerful",      production: ["punchy drums", "thick low end", "wide stereo"] };
  return                  { label: "explosive, high-octane", production: ["massive drums", "wall of sound", "distorted guitars or synths", "heavy compression"] };
};

// ---------------------------------------------------------------------------
// Danceability → groove descriptors
// ---------------------------------------------------------------------------

/**
 * @param {number|null} dance 0–100
 * @returns {string[]}
 */
export const danceabilityDescriptors = (dance) => {
  if (dance === null) return [];
  if (dance < 25) return ["non-rhythmic", "free-form feel"];
  if (dance < 50) return ["subtle groove", "head-nodding rhythm"];
  if (dance < 75) return ["danceable groove", "infectious rhythm", "syncopated beat"];
  return               ["highly danceable", "irresistible groove", "club-ready beat", "4-on-the-floor"];
};

// ---------------------------------------------------------------------------
// Happiness (valence) → mood words
// ---------------------------------------------------------------------------

/**
 * @param {number|null} happiness 0–100
 * @returns {{ primary: string, secondary: string[] }}
 */
export const moodDescriptor = (happiness) => {
  if (happiness === null) return { primary: "introspective", secondary: [] };
  if (happiness < 20) return { primary: "dark, melancholic",     secondary: ["brooding", "somber", "heavy-hearted"] };
  if (happiness < 40) return { primary: "bittersweet, reflective", secondary: ["nostalgic", "wistful", "contemplative"] };
  if (happiness < 60) return { primary: "neutral, understated",  secondary: ["earnest", "grounded"] };
  if (happiness < 80) return { primary: "uplifting, hopeful",    secondary: ["warm", "optimistic", "bright"] };
  return                    { primary: "euphoric, joyful",       secondary: ["celebratory", "radiant", "feel-good", "summer vibes"] };
};

// ---------------------------------------------------------------------------
// Acousticness → texture / production era
// ---------------------------------------------------------------------------

/**
 * @param {number|null} acousticness 0–100
 * @returns {string[]}
 */
export const acousticnessDescriptors = (acousticness) => {
  if (acousticness === null) return [];
  if (acousticness < 20) return ["fully produced", "electronic", "studio-polished", "synthetic textures"];
  if (acousticness < 45) return ["semi-produced", "organic elements mixed with electronics"];
  if (acousticness < 70) return ["predominantly acoustic", "warm organic tones", "natural room sound"];
  return                      ["fully acoustic", "raw, intimate sound", "no electronic production", "live-feel recording"];
};

// ---------------------------------------------------------------------------
// Instrumentalness → vocal presence
// ---------------------------------------------------------------------------

/**
 * @param {number|null} instrumentalness 0–100
 * @returns {{ vocalStyle: string, isInstrumental: boolean }}
 */
export const vocalDescriptor = (instrumentalness) => {
  if (instrumentalness === null) return { vocalStyle: "lead vocals", isInstrumental: false };
  if (instrumentalness >= 70) return { vocalStyle: "", isInstrumental: true };
  if (instrumentalness >= 40) return { vocalStyle: "sparse, minimal vocals", isInstrumental: false };
  if (instrumentalness >= 15) return { vocalStyle: "vocals with instrumental focus", isInstrumental: false };
  return                           { vocalStyle: "prominent lead vocals", isInstrumental: false };
};

// ---------------------------------------------------------------------------
// Speechiness → vocal delivery style
// ---------------------------------------------------------------------------

/**
 * @param {number|null} speechiness 0–100
 * @returns {string}
 */
export const speechinessDescriptor = (speechiness) => {
  if (speechiness === null) return "";
  if (speechiness >= 65) return "rap / spoken word delivery";
  if (speechiness >= 35) return "rhythmic vocal flow, half-sung half-spoken";
  return "";
};

// ---------------------------------------------------------------------------
// Liveness → production ambience
// ---------------------------------------------------------------------------

/**
 * @param {number|null} liveness 0–100
 * @returns {string}
 */
export const livenessDescriptor = (liveness) => {
  if (liveness === null) return "";
  if (liveness >= 70) return "live venue feel, crowd ambience, concert energy";
  if (liveness >= 40) return "intimate live session feel, slight room reverb";
  return "";
};

// ---------------------------------------------------------------------------
// Loudness → mix descriptor
// ---------------------------------------------------------------------------

/**
 * @param {number|null} loudness_db
 * @returns {string}
 */
export const loudnessDescriptor = (loudness_db) => {
  if (loudness_db === null) return "";
  if (loudness_db > -5)  return "loud, maximally compressed, radio-ready mix";
  if (loudness_db > -9)  return "punchy, well-compressed mix";
  if (loudness_db > -14) return "balanced dynamic range, modern mastering";
  if (loudness_db > -20) return "wide dynamic range, audiophile feel";
  return                        "very wide dynamics, intimate and quiet";
};

// ---------------------------------------------------------------------------
// Key + mode → harmonic color suggestions
// ---------------------------------------------------------------------------

const KEY_MOODS = {
  "C major":  "bright, straightforward, anthem-like",
  "C minor":  "dark, dramatic, emotionally intense",
  "D major":  "triumphant, victorious, radiant",
  "D minor":  "melancholic, introspective, serious",
  "E major":  "joyful, sharp, shimmering",
  "E minor":  "haunting, reflective, ethereal",
  "F major":  "pastoral, calm, gentle",
  "F minor":  "tragic, desolate, brooding",
  "G major":  "warm, rustic, feel-good",
  "G minor":  "somber, yearning, restless",
  "A major":  "bright, confident, celebratory",
  "A minor":  "tender, mysterious, wistful",
  "B major":  "dazzling, brilliant, complex",
  "B minor":  "lonely, introspective, pensive",
  "F# major": "distant, otherworldly, bittersweet",
  "F# minor": "turbulent, anxious, searching",
  "Ab major": "lush, romantic, nostalgic",
  "Bb major": "noble, expansive, warm",
  "Bb minor": "tragic, majestic, bittersweet",
  "Db major": "rich, warm, sensual",
  "Eb major": "heroic, bold, resonant",
};

/**
 * Return a harmonic mood description for a given key + mode.
 * Falls back gracefully when key or mode is unknown.
 * @param {string|null} key   e.g. "C", "F#", "Ab"
 * @param {string|null} mode  "major" | "minor"
 * @returns {string}
 */
export const harmonicMood = (key, mode) => {
  if (!key || !mode) return "";
  const lookup = `${key} ${mode}`;
  return KEY_MOODS[lookup] ?? `${key} ${mode} tonality`;
};

// ---------------------------------------------------------------------------
// Duration → song length hint
// ---------------------------------------------------------------------------

/**
 * @param {number|null} durationSec
 * @returns {string}
 */
export const durationHint = (durationSec) => {
  if (durationSec === null) return "";
  if (durationSec < 120) return "short, punchy track";
  if (durationSec < 210) return "standard song length";
  if (durationSec < 300) return "extended track with space to breathe";
  return "long-form, epic arrangement";
};

// ---------------------------------------------------------------------------
// Camelot → DJ/harmonic mixing context (flavor only — not needed for Suno directly)
// ---------------------------------------------------------------------------

/**
 * Describe the Camelot wheel position in plain language.
 * @param {string|null} camelot e.g. "8B", "3A"
 * @returns {string}
 */
export const camelotNote = (camelot) => {
  if (!camelot) return "";
  const suffix = camelot.slice(-1).toUpperCase();
  return suffix === "B"
    ? `${camelot} (major-key harmonic zone)`
    : `${camelot} (minor-key harmonic zone)`;
};