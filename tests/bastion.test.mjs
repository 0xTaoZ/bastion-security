import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadStatic, routeTask, searchSkills, getSkill, resolveSkill, pickMode } from "../lib/security.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { wf, indexDoc } = loadStatic(ROOT);

test("index has 48 skills and 11 workflows", () => {
  assert.equal(indexDoc.skills.length, 48);
  assert.equal(indexDoc.count, 48);
  assert.equal(wf.workflows.length, 11);
  assert.equal(Object.keys(wf.modes).length, 6);
});

test("red web task routes to web-blackbox with <=3 initial skills", () => {
  const r = routeTask(wf, indexDoc, { task: "web pentest JWT auth bypass", mode: "red" });
  assert.equal(r.mode.id, "red");
  assert.equal(r.workflow.id, "web-blackbox");
  assert.ok(r.initialSkills.length <= 3);
  assert.match(r.contextPlan.stateFile, /^\.bastion\/red-findings\.jsonl$/);
  assert.ok(r.workflow.stages.length >= 4);
});

test("blue task selects blue mode and blue/ir workflow", () => {
  const r = routeTask(wf, indexDoc, { task: "detection engineering and incident response triage" });
  assert.equal(r.mode.id, "blue");
  assert.ok(["blue", "purple"].includes(r.workflow.id));
});

test("explicit mode overrides keyword inference", () => {
  const r = routeTask(wf, indexDoc, { task: "exploit the web app", mode: "purple" });
  assert.equal(r.mode.id, "purple");
  assert.ok(r.contextPlan.stateFile.includes("purple-findings"));
});

test("search ranks JWT skill for jwt query", () => {
  const res = searchSkills(indexDoc, "jwt", 5);
  assert.ok(res.length > 0);
  assert.equal(res[0].id, "cbh-hunt-jwt-crypto");
});

test("unqualified skill name resolves", () => {
  const e = resolveSkill(indexDoc, "hunt-jwt-crypto");
  assert.ok(e);
  assert.equal(e.id, "cbh-hunt-jwt-crypto");
});

test("getSkill chunks with nextOffset and independent chunks", () => {
  const a = getSkill(ROOT, indexDoc, "cbh-hunt-jwt-crypto", { maxChars: 500, offset: 0 });
  const b = getSkill(ROOT, indexDoc, "cbh-hunt-jwt-crypto", { maxChars: 500, offset: a.nextOffset });
  assert.equal(a.found, true);
  assert.equal(a.truncated, true);
  assert.equal(a.content.length, 500);
  assert.equal(b.offset, 500);
  assert.notEqual(a.content, b.content);
});

test("getSkill missing returns suggestions", () => {
  const r = getSkill(ROOT, indexDoc, "definitely-not-a-skill");
  assert.equal(r.found, false);
  assert.ok(Array.isArray(r.suggestions));
});

test("mode inference picks red for exploitation task", () => {
  assert.equal(pickMode(wf, "get shell on target via sql injection"), "red");
});

test("context plan state files exist in config", () => {
  const files = wf.contextPlan.stateFiles.join(" ");
  assert.match(files, /\.bastion\/targets\.json/);
  assert.match(files, /\.bastion\/findings\.jsonl/);
  assert.match(files, /\.bastion\/evidence\//);
});
