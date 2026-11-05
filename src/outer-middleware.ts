// Registers Supabase's CA before any database connection is opened. Keep this
// import first: pg verifies the pooler certificate against Node's trust store.
import "./lib/supabase-ca";

import { defineMiddleware } from "astro:middleware";

/**
 * Plugins whose admin pages and dashboard widgets are for administrators only.
 *
 * EmDash adds every declared plugin page to the admin navigation without a
 * role check, but a plugin's private routes default to the `plugins:manage`
 * permission (Admin only). Editors and below therefore see a page that fails
 * with 403 when it loads. Strip these plugins from the admin manifest for
 * anyone below Admin so the entries never appear.
 */
const ADMIN_ONLY_PLUGINS = new Set(["emdash-smtp", "piano-inquiries"]);
const ADMIN_ROLE = 50;
const MANIFEST_PATH = "/_emdash/api/manifest";

type ManifestPlugin = {
	adminMode?: string;
	adminPages?: unknown[];
	dashboardWidgets?: unknown[];
	editorPanels?: unknown[];
	editorActions?: unknown[];
	portableTextBlocks?: unknown[];
	fieldWidgets?: unknown[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const onRequest = defineMiddleware(async (context, next) => {
	if (
		context.request.method !== "GET" ||
		context.url.pathname !== MANIFEST_PATH
	) {
		return next();
	}

	const response = await next();

	if ((context.locals.user?.role ?? 0) >= ADMIN_ROLE) return response;
	if (!response.ok) return response;
	if (!response.headers.get("content-type")?.includes("application/json")) {
		return response;
	}

	let manifest: unknown;
	try {
		manifest = await response.clone().json();
	} catch {
		return response;
	}
	// The API wraps its payload as `{ success: true, data: manifest }`.
	if (!isRecord(manifest) || !isRecord(manifest.data)) return response;
	const data = manifest.data;
	if (!isRecord(data.plugins)) return response;

	let changed = false;
	for (const [pluginId, value] of Object.entries(data.plugins)) {
		if (!ADMIN_ONLY_PLUGINS.has(pluginId) || !isRecord(value)) continue;

		const plugin = value as ManifestPlugin;
		const hadPages = (plugin.adminPages?.length ?? 0) > 0;
		const hadWidgets = (plugin.dashboardWidgets?.length ?? 0) > 0;
		if (!hadPages && !hadWidgets) continue;

		plugin.adminPages = [];
		plugin.dashboardWidgets = [];
		changed = true;

		const stillHasAdminUi =
			(plugin.editorPanels?.length ?? 0) > 0 ||
			(plugin.editorActions?.length ?? 0) > 0 ||
			(plugin.portableTextBlocks?.length ?? 0) > 0 ||
			(plugin.fieldWidgets?.length ?? 0) > 0;
		if (!stillHasAdminUi) plugin.adminMode = "none";
	}

	if (!changed) return response;

	const headers = new Headers(response.headers);
	headers.delete("content-length");
	headers.set("Cache-Control", "private, no-store");

	return new Response(JSON.stringify(manifest), {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
});
