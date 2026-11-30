#!/usr/bin/env node
/**
 * Flattens each Edge Function into a single self-contained index.ts.
 *
 * Why: `supabase functions deploy` bundles `../_shared/*.ts` automatically, but
 * the Supabase dashboard/Management API path only accepts one file per
 * function. Flattening keeps the repo modular (one source of truth) while still
 * letting us deploy from anywhere.
 *
 * Usage: node scripts/bundle-functions.mjs
 * Output: supabase/.deploy/<slug>/index.ts  (gitignored)
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fnDir = join(root, "supabase", "functions");
const outDir = join(root, "supabase", ".deploy");

// Dependency order for the shared modules.
const SHARED_ORDER = ["cors", "http", "supabase", "paystack", "payment-sync"];

const sharedImport = /^import[\s\S]*?from\s+["'](?:\.\.\/_shared|\.)\/([\w.-]+)\.ts["'];?[ \t]*$/gm;
const anyImport = /^import[\s\S]*?from\s+["'][^"']+["'];?[ \t]*$/gm;

function stripSharedImports(source) {
  return source.replace(sharedImport, "").replace(/\n{3,}/g, "\n\n");
}

function dropExports(source) {
  return source.replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class|type|interface|enum)\b)/gm, "");
}

function bundle(modular) {
  const parts = [];
  for (const name of SHARED_ORDER) {
    const file = join(fnDir, "_shared", `${name}.ts`);
    let source = readFileSync(file, "utf8");
    source = stripSharedImports(source);
    source = dropExports(source);
    parts.push(`// --- _shared/${name}.ts ---\n${source.trim()}`);
  }
  let body = stripSharedImports(readFileSync(modular, "utf8"));
  parts.push(`// --- ${modular.split("/").pop()} ---\n${body.trim()}`);

  let out = parts.join("\n\n");

  // Keep remote imports (esm.sh etc.) but only once, at the top.
  const remoteImports = new Set();
  out = out.replace(anyImport, (line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("import type")) return "";
    if (trimmed.includes("://")) remoteImports.add(trimmed);
    return "";
  });

  return `${[...remoteImports].join("\n")}\n\n${out.replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const slugs = readdirSync(fnDir).filter((entry) => {
  if (entry.startsWith("_") || entry.startsWith(".")) return false;
  const entry_path = join(fnDir, entry);
  return statSync(entry_path).isDirectory();
});

for (const slug of slugs) {
  const source = join(fnDir, slug, "index.ts");
  const out = join(outDir, slug, "index.ts");
  mkdirSync(dirname(out), { recursive: true });
  const code = bundle(source);
  writeFileSync(out, code);
  console.log(`${slug}: ${(code.length / 1024).toFixed(1)} KB`);
}

console.log(`\nBundled ${slugs.length} functions into supabase/.deploy`);
