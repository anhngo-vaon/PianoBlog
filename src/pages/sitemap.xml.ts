import type { APIRoute } from "astro";
import { getSiteSettings } from "emdash";

export const prerender = false;

/**
 * Sitemap index.
 *
 * EmDash generates `/sitemap-posts.xml` for the posts collection. The site's
 * hand-built pages and category archives are not collection entries, so they
 * live in `/sitemap-pages.xml` (see the sibling route).
 */
export const GET: APIRoute = async ({ url }) => {
	const settings = await getSiteSettings();
	const base = (settings.url || url.origin).replace(/\/$/, "");

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
	<sitemap>
		<loc>${base}/sitemap-posts.xml</loc>
	</sitemap>
	<sitemap>
		<loc>${base}/sitemap-pages.xml</loc>
	</sitemap>
</sitemapindex>`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
};
