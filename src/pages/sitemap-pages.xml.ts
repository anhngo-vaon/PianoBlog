import type { APIRoute } from "astro";
import { getSiteSettings, getTaxonomyTerms } from "emdash";

export const prerender = false;

/** Hand-built pages that search engines should index. */
const STATIC_PATHS = [
	"/",
	"/about",
	"/access",
	"/lessons",
	"/schedule",
	"/gallery",
	"/faq",
	"/blog",
	"/contact",
	"/trial",
	"/privacy",
	"/guide",
];

function escapeXml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

export const GET: APIRoute = async ({ url }) => {
	const settings = await getSiteSettings();
	const base = (settings.url || url.origin).replace(/\/$/, "");

	const terms = await getTaxonomyTerms("category");
	const paths = [
		...STATIC_PATHS,
		...terms.map((term) => `/category/${term.slug}`),
	];

	const entries = paths
		.map(
			(path) =>
				`\t<url>\n\t\t<loc>${escapeXml(`${base}${path}`)}</loc>\n\t</url>`,
		)
		.join("\n");

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
};
