// The cron route can run without the page middleware, so register the
// Supabase CA here as well before `runScheduledTasks` touches the database.
import "../../lib/supabase-ca";

import type { APIRoute } from "astro";
import { runScheduledTasks } from "emdash/middleware";

/**
 * Vercel Cron entry point (see `crons` in vercel.json).
 *
 * Serverless functions have no long-running process, so EmDash's in-process
 * scheduler never ticks on Vercel. Vercel calls this route on a schedule to
 * publish scheduled entries, run plugin cron tasks, and finish maintenance.
 *
 * Vercel sends `Authorization: Bearer <CRON_SECRET>` once CRON_SECRET is set
 * in the project environment. Without that secret the route refuses every
 * request rather than staying open to the internet.
 */
export const GET: APIRoute = async ({ request }) => {
	const secret = process.env.CRON_SECRET;
	const authorization = request.headers.get("authorization");

	if (!secret || authorization !== `Bearer ${secret}`) {
		return new Response("Unauthorized", { status: 401 });
	}

	const { published } = await runScheduledTasks();

	return Response.json({ ok: true, published: published.length });
};
