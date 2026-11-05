/**
 * Verifies the production database, session store and media storage settings
 * before a deploy.
 *
 * Usage:
 *   node --env-file=.env.production scripts/check-prod-env.mjs
 *
 * `.env.production` is gitignored (`.env.*`), so production credentials stay
 * out of the repository. The values are the ones that go into the Vercel
 * project's environment variables.
 */
import "./supabase-ca.mjs";

import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Redis } from "@upstash/redis";
import pg from "pg";

const REQUIRED = [
	"DATABASE_URL",
	"S3_ENDPOINT",
	"S3_BUCKET",
	"S3_REGION",
	"S3_ACCESS_KEY_ID",
	"S3_SECRET_ACCESS_KEY",
];

const RECOMMENDED = [
	"EMDASH_ENCRYPTION_KEY",
	"EMDASH_SITE_URL",
	"CRON_SECRET",
	"S3_PUBLIC_URL",
];

/**
 * Vercel has no persistent disk for Astro sessions, so the admin login needs
 * Upstash Redis. Accept both the native names and the KV_* aliases that the
 * Vercel Marketplace integration can inject.
 */
function resolveSessionStore() {
	if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
		return {
			url: process.env.UPSTASH_REDIS_REST_URL,
			token: process.env.UPSTASH_REDIS_REST_TOKEN,
			source: "UPSTASH_*",
		};
	}
	if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
		return {
			url: process.env.KV_REST_API_URL,
			token: process.env.KV_REST_API_TOKEN,
			source: "KV_*",
		};
	}
	return null;
}

const OK = "  ✓";
const FAIL = "  ✗";

/** Shows enough to recognise a value without printing the secret. */
function mask(value) {
	if (!value) return "<trống>";
	if (value.length <= 8) return "*".repeat(value.length);
	return `${value.slice(0, 4)}…${value.slice(-4)} (${value.length} ký tự)`;
}

/** Prints only the host:port part of a connection string. */
function databaseTarget(url) {
	try {
		const parsed = new URL(url);
		return `${parsed.hostname}:${parsed.port || "5432"}${parsed.pathname}`;
	} catch {
		return "<không phải URL hợp lệ>";
	}
}

function printEnvSummary() {
	console.log("\n1) Biến môi trường");

	for (const key of REQUIRED) {
		const value = process.env[key];
		const label =
			key === "DATABASE_URL" && value ? databaseTarget(value) : mask(value);
		console.log(`${value ? OK : FAIL} ${key} = ${label}`);
	}

	for (const key of RECOMMENDED) {
		const value = process.env[key];
		console.log(`${value ? OK : "  ·"} ${key} = ${value ? mask(value) : "<trống>"}`);
	}

	const missing = REQUIRED.filter((key) => !process.env[key]);
	const session = resolveSessionStore();
	console.log(
		`${session ? OK : FAIL} Redis session (UPSTASH_REDIS_REST_URL/TOKEN hoặc KV_REST_API_URL/TOKEN) = ${session ? session.source : "<trống>"}`,
	);
	if (!session) missing.push("UPSTASH_REDIS_REST_URL/TOKEN");

	if (missing.length > 0) {
		console.log(`\nThiếu biến bắt buộc: ${missing.join(", ")}`);
		return false;
	}
	return true;
}

async function checkDatabase() {
	console.log("\n2) Database");
	const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

	try {
		await client.connect();
		const info = await client.query(
			"select current_database() as db, current_user as usr, version() as version",
		);
		const { db, usr, version } = info.rows[0];
		console.log(`${OK} Kết nối được database "${db}" với user "${usr}"`);
		console.log(`    ${String(version).split(",")[0]}`);

		const tables = await client.query(
			"select count(*)::int as count from information_schema.tables where table_schema = 'public'",
		);
		const count = tables.rows[0].count;
		if (count === 0) {
			console.log(
				`${OK} Database đang trống — setup wizard sẽ tạo schema ở lần truy cập đầu`,
			);
		} else {
			console.log(`${OK} Database đã có ${count} bảng (schema EmDash đã tồn tại)`);
		}
		return true;
	} catch (error) {
		console.log(`${FAIL} Không kết nối được: ${error.message}`);
		console.log(
			"    Kiểm tra: user phải là postgres.<project-ref>, đúng host pooler, mật khẩu đã URL-encode, có ?sslmode=require",
		);
		return false;
	} finally {
		await client.end().catch(() => {});
	}
}

async function checkSessions() {
	console.log("\n3) Session store (Upstash Redis)");
	const session = resolveSessionStore();

	if (!session) {
		console.log(`${FAIL} Chưa có cấu hình Redis — admin sẽ không đăng nhập được`);
		return false;
	}

	try {
		const redis = new Redis({ url: session.url, token: session.token });
		const pong = await redis.ping();
		console.log(`${OK} Redis trả lời "${pong}" (${session.source})`);
		return true;
	} catch (error) {
		console.log(`${FAIL} Không kết nối được Redis: ${error.message}`);
		console.log(
			"    Kiểm tra URL/token của Upstash (Vercel Marketplace → Redis → .env vars)",
		);
		return false;
	}
}

async function checkStorage() {
	console.log("\n4) Media storage (S3)");
	const bucket = process.env.S3_BUCKET;
	const key = `_emdash-check-${Date.now()}.txt`;
	const client = new S3Client({
		endpoint: process.env.S3_ENDPOINT,
		region: process.env.S3_REGION,
		forcePathStyle: true,
		credentials: {
			accessKeyId: process.env.S3_ACCESS_KEY_ID,
			secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
		},
	});

	let uploaded = false;
	try {
		await client.send(
			new PutObjectCommand({
				Bucket: bucket,
				Key: key,
				Body: "emdash storage check",
				ContentType: "text/plain",
			}),
		);
		uploaded = true;
		console.log(`${OK} Upload được object vào bucket "${bucket}"`);

		if (process.env.S3_PUBLIC_URL) {
			const url = `${process.env.S3_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
			const response = await fetch(url);
			if (response.ok) {
				console.log(`${OK} S3_PUBLIC_URL đọc được object (bucket public)`);
			} else {
				console.log(
					`${FAIL} S3_PUBLIC_URL trả ${response.status} — bucket có thể đang private, hãy bỏ biến này`,
				);
			}
		}
		return true;
	} catch (error) {
		console.log(`${FAIL} Không ghi được vào bucket "${bucket}": ${error.message}`);
		console.log(
			"    Kiểm tra: S3_ENDPOINT đúng dạng https://<ref>.supabase.co/storage/v1/s3, bucket đã tạo, key chưa bị revoke",
		);
		return false;
	} finally {
		if (uploaded) {
			await client
				.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
				.catch((error) =>
					console.log(`    (không xoá được object kiểm tra: ${error.message})`),
				);
		}
	}
}

const envOk = printEnvSummary();
if (!envOk) {
	console.log("\nĐiền đủ biến bắt buộc trong .env.production rồi chạy lại.");
	process.exit(1);
}

const dbOk = await checkDatabase();
const sessionsOk = await checkSessions();
const storageOk = await checkStorage();

console.log(
	dbOk && sessionsOk && storageOk
		? "\nSẵn sàng: copy các biến này vào Vercel → Settings → Environment Variables."
		: "\nCòn lỗi ở trên — sửa trước khi deploy.",
);

process.exit(dbOk && sessionsOk && storageOk ? 0 : 1);
