/**
 * Creates the local PostgreSQL role and database used by EmDash.
 *
 * Usage: npm run db:setup
 *
 * The script asks for the "postgres" superuser password without echoing it,
 * then writes the generated application password into .env. Nothing is stored
 * anywhere except .env (gitignored).
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import pg from "pg";

const { Client } = pg;

const DB_NAME = "piano_blog";
const DB_ROLE = "emdash";
const ENV_PATH = path.resolve(process.cwd(), ".env");

function askHidden(question) {
	return new Promise((resolve) => {
		const rl = readline.createInterface({
			input: process.stdin,
			output: process.stdout,
			terminal: true,
		});
		let muted = false;
		rl._writeToOutput = (chunk) => {
			if (!muted) rl.output.write(chunk);
		};
		rl.question(question, (answer) => {
			rl.close();
			process.stdout.write("\n");
			resolve(answer);
		});
		muted = true;
	});
}

async function updateEnv(url) {
	let contents = "";
	try {
		contents = await fs.readFile(ENV_PATH, "utf8");
	} catch {
		contents = "";
	}
	const line = `DATABASE_URL=${url}`;
	if (/^DATABASE_URL=.*$/m.test(contents)) {
		contents = contents.replace(/^DATABASE_URL=.*$/m, line);
	} else {
		contents = `${contents.trimEnd()}\n${line}\n`;
	}
	await fs.writeFile(ENV_PATH, contents, "utf8");
}

async function main() {
	const password =
		process.env.PGPASSWORD || (await askHidden("PostgreSQL postgres password: "));
	if (!password) {
		console.error("No password provided.");
		process.exitCode = 1;
		return;
	}

	const client = new Client({
		host: process.env.PGHOST || "localhost",
		port: Number(process.env.PGPORT || 5432),
		user: process.env.PGUSER || "postgres",
		password,
		database: process.env.PGDATABASE || "postgres",
	});

	try {
		await client.connect();
	} catch (error) {
		console.error("Could not connect as postgres:", error.message);
		process.exitCode = 1;
		return;
	}

	try {
		const appPassword = crypto.randomBytes(24).toString("base64url");
		const quoted = client.escapeLiteral(appPassword);

		const role = await client.query(
			"SELECT 1 FROM pg_roles WHERE rolname = $1",
			[DB_ROLE],
		);
		if (role.rowCount === 0) {
			await client.query(`CREATE ROLE ${DB_ROLE} LOGIN PASSWORD ${quoted}`);
			console.log(`Created role "${DB_ROLE}".`);
		} else {
			await client.query(`ALTER ROLE ${DB_ROLE} WITH LOGIN PASSWORD ${quoted}`);
			console.log(`Updated password for role "${DB_ROLE}".`);
		}

		const db = await client.query(
			"SELECT 1 FROM pg_database WHERE datname = $1",
			[DB_NAME],
		);
		if (db.rowCount === 0) {
			await client.query(
				`CREATE DATABASE ${DB_NAME} OWNER ${DB_ROLE}`,
			);
			console.log(`Created database "${DB_NAME}".`);
		} else {
			console.log(`Database "${DB_NAME}" already exists.`);
		}

		await client.query(
			`GRANT CONNECT ON DATABASE ${DB_NAME} TO ${DB_ROLE}`,
		);

		// Connect to the app database to ensure schema privileges.
		const appClient = new Client({
			host: process.env.PGHOST || "localhost",
			port: Number(process.env.PGPORT || 5432),
			user: process.env.PGUSER || "postgres",
			password,
			database: DB_NAME,
		});
		await appClient.connect();
		await appClient.query(
			`GRANT USAGE, CREATE ON SCHEMA public TO ${DB_ROLE}`,
		);
		await appClient.query(
			`ALTER DATABASE ${DB_NAME} OWNER TO ${DB_ROLE}`,
		);
		await appClient.end();

		const url = `postgres://${DB_ROLE}:${encodeURIComponent(appPassword)}@localhost:5432/${DB_NAME}`;
		await updateEnv(url);
		console.log("\nDatabase is ready. Wrote DATABASE_URL to .env.");
		console.log("Next: npm run dev");
	} catch (error) {
		console.error("Setup failed:", error.message);
		process.exitCode = 1;
	} finally {
		await client.end();
	}
}

await main();
