/**
 * authServer.js
 * A short-lived Express server that:
 *   1. Opens the browser to the Spotify auth page.
 *   2. Captures the authorization code on the callback route.
 *   3. Returns the code to the caller and shuts itself down.
 *
 * Uses http://127.0.0.1 (not localhost) per Spotify redirect URI requirements.
 * Reference: https://developer.spotify.com/documentation/web-api/concepts/redirect_uri
 */

import express from "express";
import open from "open";
import {
  generateCodeVerifier,
  deriveCodeChallenge,
  generateState,
  buildAuthUrl,
} from "./pkce.js";

/**
 * Launch the local PKCE auth flow.
 * Resolves with { code, codeVerifier } when the user authorizes the app.
 *
 * @param {{ clientId: string, redirectUri: string, port: number }} config
 * @returns {Promise<{ code: string, codeVerifier: string }>}
 */
export const launchPkceFlow = ({ clientId, redirectUri, port }) =>
  new Promise((resolve, reject) => {
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = deriveCodeChallenge(codeVerifier);
    const state = generateState();

    const app = express();
    let server;

    app.get("/callback", (req, res) => {
      const { code, state: returnedState, error } = req.query;

      if (error) {
        res.send(`<h2>Authorization failed: ${error}</h2><p>You may close this tab.</p>`);
        server.close();
        return reject(new Error(`Spotify authorization error: ${error}`));
      }

      if (returnedState !== state) {
        res.send("<h2>State mismatch — possible CSRF attack. Request rejected.</h2>");
        server.close();
        return reject(new Error("State parameter mismatch"));
      }

      res.send(
        "<h2>✅ Authorization successful!</h2><p>You may close this tab and return to your terminal.</p>"
      );

      // Shut the server down after sending the response.
      server.close(() => resolve({ code, codeVerifier }));
    });

    server = app.listen(port, "127.0.0.1", async () => {
      const authUrl = buildAuthUrl({ clientId, redirectUri, codeChallenge, state });
      console.log("\n🎵 Opening Spotify authorization page in your browser…");
      console.log("   If it doesn't open automatically, visit:\n");
      console.log(`   ${authUrl}\n`);
      await open(authUrl);
    });

    server.on("error", reject);
  });
