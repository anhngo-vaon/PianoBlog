/**
 * Registers Supabase's CA for scripts that connect to PostgreSQL directly.
 *
 * Import this module first (side effect only):
 *
 *   import "./supabase-ca.mjs";
 *
 * Node needs the root CA because Supabase's pooler does not chain to a public
 * certificate authority, and pg 8.23 verifies `sslmode=require` strictly.
 */
import fs from "node:fs";
import tls from "node:tls";

const ca = fs.readFileSync(
	new URL("../certs/supabase-root-2021-ca.crt", import.meta.url),
	"utf8",
);

tls.setDefaultCACertificates([...tls.getCACertificates("default"), ca]);
