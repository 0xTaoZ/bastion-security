// Pure routing/query logic for the Bastion security skill library. No dependencies.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export function normalize(s) {
  return String(s || "").toLowerCase().replace(/[_\u3000]/g, " ");
}

export function tokenize(s) {
  return normalize(s)
    .split(/[^a-z0-9\u4e00-\u9fff+#.-]+/i)
    .map((t) => t.replace(/^[-.]+|[-.]+$/g, ""))
    .filter((t) => t.length >= 2 || /[\u4e00-\u9fff]/.test(t));
}

function countHits(text, keywords) {
  let n = 0;
  for (const k of keywords || []) {
    const kk = normalize(k);
    if (kk && text.includes(kk)) n += 1;
  }
  return n;
}

export function pickMode(wf, task, explicit) {
  if (explicit && wf.modes[explicit]) return explicit;
  const text = normalize(task);
  let best = null;
  let bestScore = 0;
  for (const [id, m] of Object.entries(wf.modes)) {
    const s = countHits(text, m.keywords);
    if (s > bestScore) { best = id; bestScore = s; }
  }
  return best || "red";
}

export function scoreWorkflow(w, text, mode) {
  let score = countHits(text, w.keywords);
  if ((w.modes || []).includes(mode)) score += 3;
  if (text.includes(normalize(w.id))) score += 5;
  if (w.id === "generic-build") score -= 2;
  return score;
}

export function rankWorkflows(wf, task, mode) {
  const text = normalize(task);
  return wf.workflows
    .map((w) => ({ w, score: scoreWorkflow(w, text, mode) }))
    .sort((a, b) => b.score - a.score || a.w.id.localeCompare(b.w.id));
}

export function briefSkill(entry) {
  return {
    id: entry.id,
    name: entry.name,
    source: entry.source,
    license: entry.license,
    chars: entry.chars,
    description: entry.description.slice(0, 240),
  };
}

export function searchSkills(indexDoc, query, limit = 8) {
  const list = indexDoc?.skills || [];
  const q = normalize(query);
  const lim = Math.max(1, Math.min(20, Number(limit) || 8));
  if (!q.trim()) return list.slice(0, lim).map(briefSkill);
  const tokens = tokenize(q);
  const scored = [];
  for (const e of list) {
    const id = normalize(e.id + " " + e.name);
    const desc = normalize(e.description);
    const tags = normalize((e.tags || []).join(" "));
    let s = 0;
    if (id.includes(q)) s += 20;
    if (desc.includes(q)) s += 6;
    for (const t of tokens) {
      if (id.includes(t)) s += 6;
      if (tags.includes(t)) s += 4;
      if (desc.includes(t)) s += 2;
    }
    if (s > 0) scored.push({ e, s });
  }
  if (!scored.length) return [];
  scored.sort((a, b) => b.s - a.s || a.e.id.localeCompare(b.e.id));
  return scored.slice(0, lim).map((x) => briefSkill(x.e));
}

export function resolveSkill(indexDoc, name) {
  const list = indexDoc?.skills || [];
  const q = normalize(name).trim();
  if (!q) return null;
  const exact = list.find((e) => normalize(e.id) === q || normalize(e.name) === q);
  if (exact) return exact;
  const bare = q.replace(/^(cbh|acs)[-:]/, "");
  const byBare = list
    .filter((e) => normalize(e.id).endsWith("-" + bare) || normalize(e.name) === bare)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (byBare.length) return byBare[0];
  const contains = list.filter((e) => normalize(e.id).includes(q));
  if (contains.length === 1) return contains[0];
  return null;
}

export function getSkill(baseDir, indexDoc, name, opts = {}) {
  const entry = resolveSkill(indexDoc, name);
  if (!entry) {
    return { found: false, id: String(name || ""), suggestions: searchSkills(indexDoc, name, 5).map((s) => s.id) };
  }
  const maxChars = Math.max(500, Math.min(60000, Number(opts.maxChars) || 18000));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const full = readFileSync(resolve(baseDir, "skills", entry.path), "utf8");
  const chunk = full.slice(offset, offset + maxChars);
  const nextOffset = offset + chunk.length < full.length ? offset + chunk.length : null;
  return {
    found: true,
    id: entry.id,
    name: entry.name,
    source: entry.source,
    license: entry.license,
    chars: full.length,
    offset,
    nextOffset,
    truncated: nextOffset !== null,
    content: chunk,
  };
}

export function routeTask(wf, indexDoc, { task, mode } = {}) {
  const chosenMode = pickMode(wf, task, mode);
  const modeInfo = wf.modes[chosenMode];
  const ranked = rankWorkflows(wf, task, chosenMode);
  let top = ranked[0];
  if (top.score <= 0 && mode === undefined) top = ranked.find((r) => r.w.id === "generic-build") || top;
  const w = top.w;
  const qskills = searchSkills(indexDoc, [task, ...(w.skills || [])].join(" "), 12);
  const byId = new Map(qskills.map((s) => [s.id, s]));
  const initial = [];
  for (const id of w.skills || []) {
    if (initial.length >= 3) break;
    if (byId.has(id)) initial.push(byId.get(id));
  }
  if (!initial.length) {
    for (const id of w.skills || []) {
      const entry = (indexDoc?.skills || []).find((e) => e.id === id);
      if (entry) { initial.push(briefSkill(entry)); if (initial.length >= 3) break; }
    }
  }
  const base = wf.contextPlan || {};
  return {
    found: true,
    task: String(task || "").slice(0, 400),
    mode: { id: chosenMode, label: modeInfo.label, stance: modeInfo.stance },
    workflow: {
      id: w.id,
      title: w.title,
      stages: w.stages,
      deliverables: w.deliverables,
      skillPool: w.skills,
      skillCount: (w.skills || []).length,
    },
    initialSkills: initial,
    alternates: ranked.slice(1, 4).map((r) => ({ id: r.w.id, title: r.w.title, score: r.score })),
    contextPlan: {
      systemBudgetChars: base.systemBudgetChars,
      systemBudgetTokens: Math.round((base.systemBudgetChars || 24000) / 4),
      routeBudgetChars: base.routeBudgetChars,
      skillBudgetChars: base.skillBudgetChars,
      skillFullReadThresholdChars: base.skillFullReadThresholdChars,
      keepRecentToolOutputs: base.keepRecentToolOutputs,
      compactAboveTokens: base.compactAboveTokens,
      stateFiles: base.stateFiles,
      stateFile: `.bastion/${chosenMode}-findings.jsonl`,
      rules: base.rules,
      loadPlan: [
        "1. Keep this route + mode stance in context; do not load the full skill library.",
        "2. Run `bastion get <id> --max-chars 18000` for at most 2 initialSkills, then one more per stage only when needed.",
        "3. Persist durable facts to .bastion/findings.jsonl; keep only the last 3 raw tool outputs.",
      ],
    },
    skillMatches: qskills,
  };
}

export function loadStatic(baseDir) {
  const wf = JSON.parse(readFileSync(resolve(baseDir, "workflows.json"), "utf8"));
  const indexDoc = JSON.parse(readFileSync(resolve(baseDir, "skills", "index.json"), "utf8"));
  return { wf, indexDoc };
}
