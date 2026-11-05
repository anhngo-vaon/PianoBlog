/**
 * Copy contact / trial inquiries from the old `piano_inquiries` table into the
 * `piano-inquiries` plugin's storage collection.
 *
 * Safe to run more than once: rows are keyed by `legacy-<id>` and conflicting
 * rows are left untouched.
 *
 *   node scripts/migrate-inquiries.mjs
 *
 * Reads DATABASE_URL from the environment or .env.
 */

import "./supabase-ca.mjs";

import { readFileSync } from "node:fs";
import pg from "pg";

const PLUGIN_ID = "piano-inquiries";
const COLLECTION = "inquiries";

function readEnvFile() {
	try {
		const contents = readFileSync(new URL("../.env", import.meta.url), "utf8");
		for (const line of contents.split("\n")) {
			const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
			if (match) process.env[match[1]] ??= match[2];
		}
	} catch {
		// .env is optional when DATABASE_URL is already exported.
	}
}

readEnvFile();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
	console.error("DATABASE_URL is not set.");
	process.exit(1);
}

const { Pool } = pg;
const pool = new Pool({ connectionString });

try {
	const legacy = await pool.query(
		"SELECT to_regclass('public.piano_inquiries') AS table_name",
	);
	if (!legacy.rows[0]?.table_name) {
		console.log("No piano_inquiries table found. Nothing to migrate.");
		process.exit(0);
	}

	const { rows } = await pool.query(
		`SELECT id, kind, name, email, phone, course, child, message, created_at
		 FROM piano_inquiries
		 ORDER BY id`,
	);

	let inserted = 0;
	for (const row of rows) {
		const createdAt = new Date(row.created_at).toISOString();
		const data = {
			kind: row.kind === "trial" ? "trial" : "contact",
			name: row.name,
			email: row.email,
			phone: row.phone,
			course: row.course,
			child: row.child,
			message: row.message,
			status: "new",
			createdAt,
			processedAt: null,
		};
		const result = await pool.query(
			`INSERT INTO _plugin_storage
			   (plugin_id, collection, id, data, created_at, updated_at)
			 VALUES ($1, $2, $3, $4, $5, $5)
			 ON CONFLICT (plugin_id, collection, id) DO NOTHING`,
			[PLUGIN_ID, COLLECTION, `legacy-${row.id}`, JSON.stringify(data), createdAt],
		);
		inserted += result.rowCount ?? 0;
	}

	console.log(
		`Migrated ${inserted} of ${rows.length} inquiry row(s) into ${PLUGIN_ID}/${COLLECTION}.`,
	);
} finally {
	await pool.end();
}
