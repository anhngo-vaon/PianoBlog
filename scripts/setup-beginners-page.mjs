import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Additive and repeatable: never overwrite an existing page or field.
const url = process.argv[2];
if (!url) {
	console.error("Usage: node scripts/setup-beginners-page.mjs <EmDash URL>");
	process.exit(1);
}

const seed = JSON.parse(readFileSync(new URL("../seed/seed.json", import.meta.url), "utf8"));
const definition = seed.collections.find((collection) => collection.slug === "beginners_page");
const initialPage = seed.content.beginners_page[0];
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
		console.log("Created beginners_page collection.");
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
	if (!content.items.some((item) => item.slug === initialPage.slug)) {
		run(["content", "create", definition.slug, "--slug", initialPage.slug, "--stdin"], JSON.stringify(initialPage.data));
		console.log("Created the editable beginners page.");
	} else {
		console.log("The beginners page already exists; its content was not changed.");
	}
} catch (error) {
	console.error(`Could not set up the beginners page: ${error.message}`);
	process.exitCode = 1;
}
