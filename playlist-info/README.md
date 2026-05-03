# Spotify Playlist Analyzer

Analyzes all tracks in a Spotify playlist and outputs averaged audio features and audio analysis statistics.

## Prerequisites

- **Node.js 18+** (uses native `fetch` and `crypto`)
- A [Spotify Developer App](https://developer.spotify.com/dashboard) with:
  - `http://127.0.0.1:8888/callback` registered as a Redirect URI

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy the example env file and fill in your values
cp .env.example .env
```

Edit `.env`:

```
SPOTIFY_CLIENT_ID=your_client_id_here
SPOTIFY_REDIRECT_URI=http://127.0.0.1:8888/callback
AUTH_SERVER_PORT=8888
PLAYLIST_ID=37i9dQZF1DXcBWIGoYBM5M   # replace with any playlist ID
```

> **Never commit `.env` or `.spotify_tokens.json` to source control.**  
> The `.gitignore` below excludes them.

## Usage

```bash
node src/index.js
```

On first run the script opens your browser to the Spotify login page. After you authorize, it captures the token automatically and saves it to `.spotify_tokens.json`. Subsequent runs reuse the saved token (refreshing it automatically when it expires).

## Architecture

```
src/
├── index.js          # Orchestration pipeline
├── pkce.js           # Pure PKCE crypto + token exchange functions
├── authServer.js     # Short-lived local Express server for the OAuth callback
├── spotifyClient.js  # Spotify API fetch wrappers (rate-limit aware)
├── analysis.js       # Pure aggregation / statistics functions
├── report.js         # Console report formatter
└── tokenStore.js     # File-based token persistence
```

### Functional design principles

- **No shared mutable state** — all functions take inputs and return new values.
- **Side-effects isolated** — I/O happens only in `index.js`, `authServer.js`, and `tokenStore.js`.
- **Batch & paginate** — playlist items are fully paginated; audio features are batched 100 at a time (API max).
- **Concurrency-limited analysis** — audio analysis calls run 3 at a time with a small polite delay to avoid rate limits.
- **Exponential backoff** — all fetch calls retry up to 5 times on HTTP 429, respecting the `Retry-After` header.

## Output

```
────────────────────────────────────────────────────────────
  🎵  SPOTIFY PLAYLIST ANALYSIS
────────────────────────────────────────────────────────────
  Playlist : Today's Top Hits
  Owner    : Spotify
  Tracks   : 50 analyzed

────────────────────────────────────────────────────────────
  🎚   AVERAGE AUDIO FEATURES
────────────────────────────────────────────────────────────
  Danceability        : 72.4%
  Energy              : 68.1%
  ...
  Tempo               : 121.3 BPM
  Duration            : 3:24

────────────────────────────────────────────────────────────
  🎹   MOST COMMON KEY & MODE  (audio features)
────────────────────────────────────────────────────────────
  Key                 : C♯/D♭
  Mode                : major
  Time Signature      : 4/4

────────────────────────────────────────────────────────────
  🔬   AVERAGE AUDIO ANALYSIS (track-level)
────────────────────────────────────────────────────────────
  Tempo               : 121.5 BPM (confidence: 88.2%)
  ...

────────────────────────────────────────────────────────────
  📊   AVERAGE STRUCTURAL COMPLEXITY  (audio analysis)
────────────────────────────────────────────────────────────
  bars      : avg 96 per track, avg confidence 83.1%
  beats     : avg 384 per track, avg confidence 88.5%
  ...
```

## Scopes requested

| Scope | Reason |
|---|---|
| `playlist-read-private` | Access private playlists owned by the user |
| `playlist-read-collaborative` | Access collaborative playlists |

Audio features and audio analysis are catalog endpoints that require only a valid access token — no additional scope.

## Spotify Developer Terms compliance

- **Attribution**: Always display "Powered by Spotify" in any UI built on top of this data.
- **No caching beyond immediate use**: The script does not persist track audio data — only auth tokens.
- **No ML training**: This data must not be used to train machine learning models per Spotify's ToS.

## .gitignore

Add these lines to your `.gitignore`:

```
.env
.spotify_tokens.json
node_modules/
```
