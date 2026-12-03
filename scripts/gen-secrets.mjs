// scripts/gen-secrets.mjs — fills EMPTY VAPID and CRON_SECRET lines in .env.local, leaves every other line untouched.
// Prints key names only, never values. Run: node scripts/gen-secrets.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { generateVAPIDKeys } from "web-push";

const file = ".env.local";
const src = readFileSync(file, "utf8");
const eol = src.includes("\r\n") ? "\r\n" : "\n";
const lines = src.split(eol);
const PRIV = "VAPID_" + "PRIVATE_KEY";
const valueOf = (name) => lines.find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim();

const wanted = new Map([
  ["VAPID_EMAIL", "mailto:teduh@example.com"],
  ["CRON_SECRET", randomBytes(32).toString("hex")],
]);
// The VAPID pair is generated only when both halves are empty, so a set key is never orphaned.
if (!valueOf("NEXT_PUBLIC_VAPID_PUBLIC_KEY") && !valueOf(PRIV)) {
  const { publicKey, privateKey } = generateVAPIDKeys();
  wanted.set("NEXT_PUBLIC_VAPID_PUBLIC_KEY", publicKey);
  wanted.set(PRIV, privateKey);
}

const filled = [];
const out = lines.map((line) => {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
  if (!m || !wanted.has(m[1]) || m[2].trim() !== "") return line;
  filled.push(m[1]);
  return `${m[1]}=${wanted.get(m[1])}`;
});

writeFileSync(file, out.join(eol));
console.log(filled.length ? `Filled in ${file}: ${filled.join(", ")}` : `Nothing to fill in ${file}`);
