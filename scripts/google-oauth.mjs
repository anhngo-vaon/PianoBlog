/**
 * Get a Google OAuth refresh token for the emdash-smtp "Google / Gmail"
 * provider (Gmail API, scope gmail.send).
 *
 *   1. Google Cloud Console → enable "Gmail API".
 *   2. OAuth consent screen → add your Google account as a test user.
 *   3. Credentials → Create credentials → OAuth client ID → type "Desktop app".
 *   4. Run:
 *
 *        node scripts/google-oauth.mjs --client-id <ID> --client-secret <SECRET>
 *
 *      (or set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)
 *
 *   5. Open the printed URL, approve access, and copy the refresh token into
 *      Admin → SMTP Providers → Google / Gmail.
 *
 * The local callback listens on 127.0.0.1 only. Nothing is sent anywhere except
 * Google's OAuth endpoints.
 */

import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const SCOPE = "https://www.googleapis.com/auth/gmail.send";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TIMEOUT_MS = 5 * 60 * 1000;

function arg(name) {
	const index = process.argv.indexOf(`--${name}`);
	if (index !== -1 && process.argv[index + 1]) return process.argv[index + 1];
	const prefixed = process.argv.find((value) => value.startsWith(`--${name}=`));
	return prefixed ? prefixed.slice(name.length + 3) : undefined;
}

const clientId = arg("client-id") ?? process.env.GOOGLE_CLIENT_ID;
const clientSecret = arg("client-secret") ?? process.env.GOOGLE_CLIENT_SECRET;
const port = Number(arg("port") ?? 4325);
const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;

if (!clientId || !clientSecret) {
	console.error(
		"Missing credentials.\n\nUsage:\n  node scripts/google-oauth.mjs --client-id <ID> --client-secret <SECRET>\n\nOr set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
	);
	process.exit(1);
}

// PKCE keeps the code exchange bound to this process.
const verifier = randomBytes(48).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const state = randomBytes(16).toString("hex");

const authUrl = new URL(AUTH_URL);
authUrl.searchParams.set("client_id", clientId);
authUrl.searchParams.set("redirect_uri", redirectUri);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("scope", SCOPE);
authUrl.searchParams.set("access_type", "offline");
authUrl.searchParams.set("prompt", "consent");
authUrl.searchParams.set("code_challenge", challenge);
authUrl.searchParams.set("code_challenge_method", "S256");
authUrl.searchParams.set("state", state);

let settled = false;

const server = createServer(async (request, response) => {
	const url = new URL(request.url ?? "/", redirectUri);
	if (url.pathname !== "/oauth2callback") {
		response.writeHead(404).end("Not found");
		return;
	}

	const error = url.searchParams.get("error");
	const code = url.searchParams.get("code");
	const returnedState = url.searchParams.get("state");

	response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });

	if (error) {
		response.end("<p>Authorization was denied. You can close this tab.</p>");
		console.error(`\nGoogle returned an error: ${error}`);
		finish(1);
		return;
	}
	if (!code || returnedState !== state) {
		response.end("<p>Invalid callback. You can close this tab.</p>");
		console.error("\nInvalid callback: missing code or state mismatch.");
		finish(1);
		return;
	}

	try {
		const tokenResponse = await fetch(TOKEN_URL, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: new URLSearchParams({
				code,
				client_id: clientId,
				client_secret: clientSecret,
				redirect_uri: redirectUri,
				grant_type: "authorization_code",
				code_verifier: verifier,
			}),
		});
		const tokens = await tokenResponse.json();

		if (!tokenResponse.ok) {
			response.end("<p>Token exchange failed. Check the terminal.</p>");
			console.error("\nToken exchange failed:", tokens);
			finish(1);
			return;
		}

		response.end("<p>Done. You can close this tab and return to the terminal.</p>");
		console.log("\nRefresh token (paste this into Admin → SMTP Providers → Google / Gmail):\n");
		console.log(tokens.refresh_token);
		console.log(
			"\nIf no refresh token was printed, revoke the app at https://myaccount.google.com/permissions and run this script again.",
		);
		finish(0);
	} catch (exchangeError) {
		response.end("<p>Token exchange failed. Check the terminal.</p>");
		console.error("\nToken exchange failed:", exchangeError);
		finish(1);
	}
});

function finish(code) {
	if (settled) return;
	settled = true;
	server.close();
	setTimeout(() => process.exit(code), 50);
}

server.listen(port, "127.0.0.1", () => {
	console.log("Open this URL in a browser and approve access:\n");
	console.log(authUrl.toString());
	console.log(`\nWaiting for the callback on ${redirectUri} (5 minutes)…`);
});

setTimeout(() => {
	if (settled) return;
	console.error("\nTimed out waiting for authorization.");
	finish(1);
}, TIMEOUT_MS).unref();
