/**
 * Teaches Node to trust Supabase's certificate chain.
 *
 * Supabase's pooler serves "Supabase Root 2021 CA", which is not part of Node's
 * default trust store. pg 8.23 treats `sslmode=require` as verify-full, so
 * without this the connection fails with SELF_SIGNED_CERT_IN_CHAIN.
 *
 * The PEM is imported with `?raw`, so Vercel bundles it into the server
 * function instead of relying on a file path that only exists at build time.
 * Importing this module registers the CA for every later TLS connection in the
 * process, including EmDash's migrations.
 */
import tls from "node:tls";
import supabaseRootCa from "../../certs/supabase-root-2021-ca.crt?raw";

const defaultCertificates = tls.getCACertificates("default");
tls.setDefaultCACertificates([...defaultCertificates, supabaseRootCa]);
