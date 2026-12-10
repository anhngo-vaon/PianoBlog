import node from "@astrojs/node";
import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import { defineConfig, sessionDrivers } from "astro/config";
import emdash, { local, s3 } from "emdash/astro";
import { google } from "emdash/auth/providers/google";
import { postgres } from "emdash/db";
import { emdashSmtp } from "emdash-smtp";
import { loadEnv } from "vite";

// Astro loads .env for the app, but astro.config.mjs is evaluated before that,
// so read the database URL explicitly here.
const env = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
const readEnv = (key) => process.env[key] ?? env[key];

const databaseUrl = readEnv("DATABASE_URL");

// Vercel sets VERCEL=1 for both the build and the functions it runs. Local dev
// and the Docker image keep the Node adapter so `pnpm start` still works.
const onVercel = Boolean(process.env.VERCEL);

// Astro sessions back the admin login. The Node adapter supplies a filesystem
// driver; Vercel has no persistent disk, so it needs an external store.
// Upstash Redis (also what the Vercel Marketplace Redis integration injects)
// provides the REST URL/token pair below. Without it the admin cannot sign in.
const upstashUrl = readEnv("UPSTASH_REDIS_REST_URL");
const upstashToken = readEnv("UPSTASH_REDIS_REST_TOKEN");
const kvUrl = readEnv("KV_REST_API_URL");
const kvToken = readEnv("KV_REST_API_TOKEN");
const hasSessionStore = Boolean(
	(upstashUrl && upstashToken) || (kvUrl && kvToken),
);

if (onVercel && !hasSessionStore) {
	throw new Error(
		"Vercel needs a Redis session store. Set UPSTASH_REDIS_REST_URL and " +
			"UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_URL / KV_REST_API_TOKEN) " +
			"in the Vercel project before building.",
	);
}

// Media: S3-compatible storage (Supabase Storage, R2, AWS S3) when configured,
// otherwise the local filesystem used for development. Only `publicUrl` is
// passed explicitly so Astro can build image remote patterns at build time;
// the credentials are read from S3_* in process.env by the adapter at runtime,
// so they never end up in the server bundle.
const s3PublicUrl = readEnv("S3_PUBLIC_URL");
const storage =
	readEnv("S3_ENDPOINT") && readEnv("S3_BUCKET")
		? s3(s3PublicUrl ? { publicUrl: s3PublicUrl } : {})
		: local({
				directory: "./uploads",
				baseUrl: "/_emdash/api/media/file",
			});

// Contact / trial-lesson inquiries. Runs in-process (format "standard") so the
// site does not need a sandbox runner. The descriptor is the trust contract:
// it declares the plugin-owned storage collection and its admin page.
const inquiriesPlugin = {
	id: "piano-inquiries",
	version: "0.1.0",
	entrypoint: "piano-inquiries",
	format: "standard",
	storage: {
		inquiries: { indexes: ["status", "kind", "createdAt"] },
	},
	adminPages: [{ path: "/inquiries", label: "Inquiries", icon: "inbox" }],
	adminWidgets: [{ id: "recent-inquiries", title: "お問い合わせ", size: "half" }],
};

const editorGuidePlugin = {
	id: "piano-editor-guide",
	version: "0.1.0",
	entrypoint: "piano-editor-guide",
	format: "standard",
	adminPages: [{ path: "/guide", label: "更新ガイド", icon: "book-open" }],
};

export default defineConfig({
	output: "server",
	adapter: onVercel ? vercel({ maxDuration: 60 }) : node({ mode: "standalone" }),
	// Local dev and Docker get Astro's implicit filesystem driver from the Node
	// adapter; only Vercel needs an explicit one.
	session: onVercel
		? {
				// With the UPSTASH_* pair the driver reads its own env at request
				// time, so the token is not baked into the server bundle. The
				// Vercel Marketplace integration's KV_* aliases have to be passed
				// explicitly.
				driver: sessionDrivers.upstash(
					upstashUrl && upstashToken ? {} : { url: kvUrl, token: kvToken },
				),
			}
		: undefined,
	image: {
		layout: "constrained",
		responsiveStyles: true,
	},
	integrations: [
		react(),
		emdash({
			// Google sign-in for the admin. Credentials come from
			// EMDASH_OAUTH_GOOGLE_CLIENT_ID / EMDASH_OAUTH_GOOGLE_CLIENT_SECRET.
			// Passkeys keep working alongside it.
			authProviders: [google()],
			// Hides admin-only plugin pages from roles below Admin, so editors
			// no longer see entries that would fail with 403 when opened.
			middleware: { outer: "./src/outer-middleware.ts" },
			database: postgres({
				connectionString: databaseUrl,
				// Every serverless instance keeps its own pool, so a large max
				// multiplies across concurrent functions and exhausts the
				// database's connection limit. The pooler in front of the
				// database handles the real concurrency.
				pool: { min: 0, max: onVercel ? 3 : 10 },
			}),
			storage,
			plugins: [inquiriesPlugin, editorGuidePlugin, emdashSmtp()],
		}),
	],
	devToolbar: { enabled: false },
});
