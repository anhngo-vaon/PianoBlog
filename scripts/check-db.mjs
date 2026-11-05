/**
 * Checks the configured PostgreSQL connection (normally the Supabase pooler)
 * and reports whether EmDash's schema is already present.
 *
 *   pnpm db:check
 *
 * Reads DATABASE_URL from the environment or .env. Safe: it only runs SELECTs.
 */
import "./supabase-ca.mjs";

import { readFileSync } from "node:fs";
import pg from "pg";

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

let target = "<không đọc được host>";
try {
	const parsed = new URL(connectionString);
	target = `${parsed.hostname}:${parsed.port || "5432"}${parsed.pathname}`;
} catch {
	// The connection attempt below will report the real error.
}

const client = new pg.Client({ connectionString, connectionTimeoutMillis: 15000 });

try {
	await client.connect();

	const info = await client.query(
		"select current_database() as db, current_user as usr, version() as version",
	);
	const { db, usr, version } = info.rows[0];
	console.log(`✓ Kết nối ${target}`);
	console.log(`  database: ${db} | user: ${usr}`);
	console.log(`  ${String(version).split(",")[0]}`);

	const tables = await client.query(
		"select table_name from information_schema.tables where table_schema = 'public' order by table_name",
	);
	const names = tables.rows.map((row) => row.table_name);

	if (names.length === 0) {
		console.log(
			"✓ Database trống — setup wizard tại /_emdash/admin sẽ tạo schema.",
		);
	} else {
		console.log(`✓ Đã có ${names.length} bảng trong public`);
		console.log(`  ${names.slice(0, 12).join(", ")}${names.length > 12 ? "…" : ""}`);
	}
} catch (error) {
	console.error(`✗ Không kết nối được ${target}`);
	console.error(`  ${error.code || ""} ${error.message}`.trim());

	if (error.code === "28P01") {
		console.error(
			"\n  Mật khẩu database sai. Reset tại Supabase → Project Settings →\n" +
				"  Database → Reset database password, rồi cập nhật DATABASE_URL.",
		);
	} else if (error.code === "SELF_SIGNED_CERT_IN_CHAIN") {
		console.error(
			"\n  Thiếu CA của Supabase. Kiểm tra certs/supabase-root-2021-ca.crt\n" +
				"  và scripts/supabase-ca.mjs.",
		);
	}
	process.exitCode = 1;
} finally {
	await client.end().catch(() => {});
}
