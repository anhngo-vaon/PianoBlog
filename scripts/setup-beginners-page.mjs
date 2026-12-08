import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Additive and repeatable: never overwrite an existing page or field.
const url = process.argv[2];
const collectionSlug = process.argv[3] || "beginners_page";
if (!url) {
	console.error("Usage: node scripts/setup-beginners-page.mjs <EmDash URL> [beginners_page|contact_settings|school_features|access_page]");
	process.exit(1);
}

const seed = JSON.parse(readFileSync(new URL("../seed/seed.json", import.meta.url), "utf8"));
if (!["beginners_page", "contact_settings", "school_features", "access_page"].includes(collectionSlug)) {
	console.error("Unsupported collection.");
	process.exit(1);
}
const definition = seed.collections.find((collection) => collection.slug === collectionSlug);
const initialEntries = seed.content[collectionSlug];
const cli = fileURLToPath(new URL("../node_modules/emdash/dist/cli/index.mjs", import.meta.url));

function run(args, stdin) {
	const result = spawnSync(process.execPath, [cli, ...args, "--url", url, "--json"], {
		input: stdin,
		encoding: "utf8",
		env: process.env,
	});
	if (result.error || result.status !== 0) {
		throw new Error(result.stderr?.trim() || result.stdout?.trim() || result.error?.message || "EmDash command failed");
	}
	return JSON.parse(result.stdout);
}

try {
	const collections = run(["schema", "list"]);
	if (!collections.some((collection) => collection.slug === definition.slug)) {
		run(["schema", "create", definition.slug, "--label", definition.label, "--label-singular", definition.labelSingular]);
		console.log(`Created ${definition.slug} collection.`);
	}
	const schema = run(["schema", "get", definition.slug]);
	for (const field of definition.fields) {
		const existing = schema.fields.find((item) => item.slug === field.slug);
		if (existing) {
			if (existing.type !== field.type) throw new Error(`Field ${field.slug} has type ${existing.type}, expected ${field.type}.`);
			continue;
		}
		const args = ["schema", "add-field", definition.slug, field.slug, "--type", field.type, "--label", field.label];
		if (field.required) args.push("--required");
		run(args);
		console.log(`Added ${field.slug}.`);
	}
	const content = run(["content", "list", definition.slug]);
	for (const entry of initialEntries) {
		if (!content.items.some((item) => item.slug === entry.slug)) {
			run(["content", "create", definition.slug, "--slug", entry.slug, "--stdin"], JSON.stringify(entry.data));
			console.log(`Created ${definition.slug}/${entry.slug}.`);
		} else {
			console.log(`${definition.slug}/${entry.slug} already exists; its content was not changed.`);
		}
	}
} catch (error) {
	console.error(`Could not set up ${collectionSlug}: ${error.message}`);
	process.exitCode = 1;
}
