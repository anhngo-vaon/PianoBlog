import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import emdash, { local } from "emdash/astro";
import { postgres } from "emdash/db";
import { emdashSmtp } from "emdash-smtp";
import { loadEnv } from "vite";

// Astro loads .env for the app, but astro.config.mjs is evaluated before that,
// so read the database URL explicitly here.
const env = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
const databaseUrl = process.env.DATABASE_URL ?? env.DATABASE_URL;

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
};

export default defineConfig({
	output: "server",
	adapter: node({
		mode: "standalone",
	}),
	image: {
		layout: "constrained",
		responsiveStyles: true,
	},
	integrations: [
		react(),
		emdash({
			// Hides admin-only plugin pages from roles below Admin, so editors
			// no longer see entries that would fail with 403 when opened.
			middleware: { outer: "./src/outer-middleware.ts" },
			database: postgres({
				connectionString: databaseUrl,
				pool: { min: 0, max: 10 },
			}),
			storage: local({
				directory: "./uploads",
				baseUrl: "/_emdash/api/media/file",
			}),
			plugins: [inquiriesPlugin, emdashSmtp()],
		}),
	],
	devToolbar: { enabled: false },
});
