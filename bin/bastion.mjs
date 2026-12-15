#!/usr/bin/env node
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { loadStatic, routeTask, searchSkills, getSkill } from "../lib/security.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const cmd = args[0] || "help";

function flag(name, fallback) {
  const i = args.indexOf("--" + name);
  if (i === -1) return fallback;
  const v = args[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
}

function positional() {
  const out = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith("--")) { i++; continue; }
    out.push(args[i]);
  }
  return out;
}

function print(x) {
  process.stdout.write(JSON.stringify(x, null, 2) + "\n");
}

const { wf, indexDoc } = loadStatic(ROOT);

if (cmd === "route") {
  const task = flag("task", positional().join(" "));
  const mode = flag("mode", undefined);
  if (!task) { console.error("usage: bastion route --task \"<task>\" [--mode red|blue|purple|white-box|black-box|grey-box]"); process.exit(2); }
  print(routeTask(wf, indexDoc, { task: String(task), mode: mode === true ? undefined : mode }));
} else if (cmd === "search") {
  const q = positional().join(" ");
  print({ query: q, results: searchSkills(indexDoc, q, Number(flag("limit", 8))) });
} else if (cmd === "get") {
  const id = positional()[0];
  if (!id) { console.error("usage: bastion get <skill-id> [--max-chars 18000] [--offset 0]"); process.exit(2); }
  const r = getSkill(ROOT, indexDoc, id, { maxChars: Number(flag("max-chars", 18000)), offset: Number(flag("offset", 0)) });
  if (flag("raw", false) === true && r.found) process.stdout.write(r.content);
  else print(r);
} else if (cmd === "list") {
  const sources = {};
  for (const s of indexDoc.skills) sources[s.source] = (sources[s.source] || 0) + 1;
  print({
    skills: indexDoc.count,
    sources,
    modes: Object.keys(wf.modes),
    workflows: wf.workflows.map((w) => ({ id: w.id, title: w.title, modes: w.modes, skills: (w.skills || []).length })),
    contextPlan: wf.contextPlan,
  });
} else if (cmd === "validate") {
  const missing = [];
  let chars = 0;
  for (const s of indexDoc.skills) {
    const p = resolve(ROOT, "skills", s.path);
    if (!existsSync(p)) missing.push(s.id);
    else chars += s.chars || 0;
  }
  const ok = missing.length === 0 && indexDoc.count === indexDoc.skills.length;
  print({ ok, skills: indexDoc.skills.length, expected: indexDoc.count, workflows: wf.workflows.length, modes: Object.keys(wf.modes).length, indexChars: chars, missing });
  process.exit(ok ? 0 : 1);
} else {
  console.log(`bastion — agent-native security architecture library

Usage:
  node bin/bastion.mjs route --task "<task>" [--mode red|blue|purple|white-box|black-box|grey-box]
  node bin/bastion.mjs search "<query>" [--limit 8]
  node bin/bastion.mjs get <skill-id> [--max-chars 18000] [--offset 0] [--raw]
  node bin/bastion.mjs list
  node bin/bastion.mjs validate`);
}
