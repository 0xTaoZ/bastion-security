# BASTION Architecture

BASTION is a context architecture for security agents. It treats security work as a pipeline with six layers, a fixed evidence gate, and a hard token budget. The library is intentionally small at read time and complete at rest.

## Design goals

1. **Bound the context.** No task should require loading more than two skill documents before the first action.
2. **Make state durable.** Findings live in files, not in the conversation window.
3. **Make work reproducible.** Every verified finding carries request, response, evidence path and payload.
4. **Keep modes orthogonal.** Red, blue, purple, white-box, black-box and grey-box change stance, not the pipeline.
5. **Stay portable.** One JSON file and one ESM CLI; any agent with a shell can use it.

## Layered model

### L0 — Intent and mode

`workflows.json → modes` defines six stances:

| Mode | Scope | Primary question | Output |
|---|---|---|---|
| `red` | Any external or internal surface | How do I reach the objective? | Exploit chain + evidence |
| `blue` | Logs, endpoints, detections | What would this look like and how do I catch it? | Detection + response steps |
| `purple` | Both | Does the detection fire on the real technique? | Atomic result + ATT&CK map |
| `white-box` | Source and build artifacts | What does the code assume and where does it break? | Source-grounded finding |
| `black-box` | External observation only | What is exposed without credentials? | Surface map + probes |
| `grey-box` | Authenticated internal view | What can a low-privileged identity reach? | Privesc / lateral path |

Mode selection: explicit `--mode` wins; otherwise keyword scoring over `modes[m].keywords`.

### L1 — Workflow engine

Each workflow is a record:

```json
{
  "id": "web-blackbox",
  "title": "Web / API external engagement",
  "modes": ["red", "black-box"],
  "keywords": ["web", "api", "sqli", "..."],
  "stages": ["S0 scope + asset inventory", "S1 route/param/JS map", "S2 vuln sweep", "S3 shortest exploit chain", "S4 evidence + report"],
  "skills": ["cbh-bb-methodology", "..."],
  "deliverables": ["asset table", "attack-path map", "verified findings", "exploit chain", "impact + remediation"]
}
```

The router ranks workflows by keyword hits + mode affinity; `generic-build` is the low-priority fallback for direct build work.

### L2 — Skill layer

`skills/index.json` is a flat catalog:

```json
{
  "id": "cbh-hunt-jwt-crypto",
  "name": "hunt-jwt-crypto",
  "source": "cbh",
  "license": "MIT",
  "path": "library/cbh/hunt-jwt-crypto/SKILL.md",
  "chars": 17924,
  "description": "..."
}
```

48 skills: 33 from Claude-BugHunter (MIT), 15 from Anthropic Cybersecurity Skills (Apache-2.0). Skill documents stay in their native `SKILL.md` format with front-matter so they remain usable by other skill loaders.

`get` returns at most 18,000 chars per call and reports `offset`, `nextOffset`, `truncated`. A long skill is read in two or three calls, only when the stage needs it.

### L3 — Execution layer

`lib/security.mjs` is pure ESM with no runtime dependencies:

- `normalize`, `tokenize`
- `pickMode`
- `rankWorkflows`, `scoreWorkflow`
- `searchSkills` (id hits > tag hits > description hits)
- `resolveSkill` (exact id, exact name, unqualified suffix, unique substring)
- `getSkill` (chunked read, cap 500–60,000 chars)
- `routeTask`
- `loadStatic`

`bin/bastion.mjs` exposes `route`, `search`, `get`, `list`, `validate`.

### L4 — State and evidence

```
.bastion/
  targets.json        # asset inventory, services, notes
  findings.jsonl      # append-only findings
  evidence/           # raw request/response captures, hashes
```

Finding schema:

| Field | Required | Meaning |
|---|---|---|
| `ts` | yes | ISO 8601 timestamp |
| `target` | yes | host, URL, repo, or identity |
| `stage` | yes | S0–S4 |
| `category` | yes | auth, injection, access-control, crypto, ... |
| `title` | yes | one line |
| `severity` | yes | info / low / medium / high / critical |
| `confidence` | yes | hypothesis / candidate / verified |
| `payload` | verified only | exact payload or input |
| `request` | verified only | exact request or command |
| `response` | verified only | response snippet or output |
| `evidence` | verified only | relative path under `.bastion/evidence/` |
| `status` | yes | open / confirmed / false-positive / fixed |
| `next` | no | next concrete action |

### L5 — Deliverable

Every workflow ends with:

1. Targets
2. Map
3. Findings
4. Chain
5. Impact & next

The report is generated from the ledger, never from memory. A finding with `confidence != verified` is placed in a separate "unverified" list.

## Stage gates

| Gate | Pass condition | Failure action |
|---|---|---|
| S0 | Target resolves; asset table has at least one row; scope boundary named | Re-resolve DNS / path; do not proceed |
| S1 | At least one route, parameter or endpoint mapped; auth model identified | Expand JS/route discovery |
| S2 | Each tested class has a result: hit, miss, or blocked | Record miss; continue sweep |
| S3 | A path from entry to objective is written as ordered commands/payloads | Return to S2 with the missing class |
| S4 | Every verified finding has request + response + evidence path | Re-run the probe; downgrade to hypothesis |

A stage gate is a checklist for the agent, not a human approval step. The agent checks it against the ledger and proceeds.

## Context budget

| Item | Default | Rationale |
|---|---:|---|
| System prompt | 24,000 chars (~6k tokens) | Enough for stance, output shape, rules |
| Route result | 4,000 chars (~1k tokens) | Mode, workflow, stages, deliverables, skills |
| Skill chunk | 18,000 chars (~4.5k tokens) | One full skill or a clean half |
| Skills per stage | 2 | Prevents catalog dumping |
| Raw tool outputs | 3 | Keeps recent evidence, drops stale logs |
| Compact threshold | 60,000 tokens | Trigger summary/ledger write |

Full library: 939,086 chars ≈ 233,677 tokens. Default route + two skills: ~16,000 tokens. **−93.2%**.

## Security methodology

Workflows follow the same reasoning chain regardless of target type:

1. **Assets** — enumerate hosts, endpoints, repos, identities, cloud resources.
2. **Trust boundaries** — where input crosses into code, where identity is asserted, where secrets live.
3. **Authentication** — session, token, MFA, recovery, federation.
4. **Authorization** — object-level and function-level checks; role assumptions.
5. **Input handling** — parsers, encoders, template engines, deserializers, query builders.
6. **Execution** — command, file, template, deserialization, upload, dependency hooks.
7. **Persistence** — scheduled tasks, services, startup, keys, webhooks, tokens.
8. **Exfiltration** — outbound channels, logging, egress controls.
9. **Detection** — what the telemetry would show (blue/purple modes).
10. **Report** — reproducible request/response, impact, remediation.

Every stage writes back to the ledger. Unknowns stay `hypothesis`; only artifacts upgrade a finding to `verified`.

## Failure modes and fixes

| Failure | Symptom | Fix |
|---|---|---|
| Catalog dump | Prompt includes dozens of skills | Enforce two-skill cap; keep only route + current chunk |
| Chat-memory drift | Prior request/response lost after compaction | Write to `findings.jsonl`; reload by target |
| Verification shortcut | "Should work" lands as verified | Require request + response + evidence path |
| Mode confusion | Blue answer inside red engagement | Reselect mode via `route --mode`; stance is explicit |
| Duplicate findings | Same bug counted twice | Dedupe on `target + category + title` |
| Stale raw output | Full 50k log in context | Keep last 3; extract fields and discard |
| Skill miss | Query returns nothing | Try shorter tokens, source prefix, `search` with synonyms |

## Extending the library

Add a skill:

1. Create `skills/library/<source>/<name>/SKILL.md`.
2. Add an entry to `skills/index.json` with `id`, `name`, `source`, `license`, `path`, `chars`, `description`.
3. Add the skill id to the relevant workflow's `skills` array in `workflows.json`.
4. Run `node bin/bastion.mjs validate` and `npm test`.

Add a workflow: add an object to `workflows.json → workflows` with stages, skills, deliverables and modes; the router picks it up automatically.

## Integration surfaces

| Consumer | Entry |
|---|---|
| DSH 0.3 agent | Read `llms.txt` / `AGENTS.md`, run `node bin/bastion.mjs route` |
| Claude Code / Codex | Add repo to workspace; follow `AGENTS.md` |
| Custom agent | Import `lib/security.mjs` as ESM; call `routeTask`, `getSkill` |
| CI | `node bin/bastion.mjs validate && npm test` |

## License boundary

BASTION's own code and docs are MIT. The 48 bundled skills keep their upstream licenses: MIT for Claude-BugHunter, Apache-2.0 for Anthropic Cybersecurity Skills. Full texts under `licenses/`.
