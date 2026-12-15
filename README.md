# BASTION · 堡垒

**Agent-native cybersecurity architecture library — 48 on-demand skills, 11 workflows, 6 modes, one evidence ledger.**
Built for DeepSeek Harness 0.3.x and any agent that can run two commands.

[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-0.3.x-0f766e)](https://github.com/0xTaoZ/molt)
[![Skills](https://img.shields.io/badge/skills-48-111827)](#skill-library)
[![Workflows](https://img.shields.io/badge/workflows-11-b91c1c)](#workflows)
[![Modes](https://img.shields.io/badge/modes-6-7c3aed)](#modes)
[![Smoke-tested](https://img.shields.io/badge/smoke%20tested-passing-16a34a)](#validation)
[![License](https://img.shields.io/badge/license-MIT%20%2B%20Apache--2.0-blue)](#license)

---

## The problem

Security agents fail in two directions.

1. **Too little context.** They answer from memory, miss the parser quirk, skip the verification step, and write "you could try…" instead of a payload that lands.
2. **Too much context.** They paste an entire 818-skill library into the prompt, burn 200k+ tokens before touching the target, and lose the actual finding in the noise.

BASTION fixes both. It is an architecture contract plus a routing layer: **route first, load two skills, execute the stage, write the evidence, drop the raw output.** The full library is on disk; the agent only ever holds the slice it needs.

| Path | What is in context | Tokens |
|---|---:|---:|
| Dump the full library | 939,086 chars | 233,677 |
| Route + 2 skills | 24,000 system + 4,000 route + 36,000 skill chars | ~16,000 |
| **Reduction** | | **−93.2%** |

Numbers measured with `o200k_base`; re-run with any tokenizer and the ratio holds.

---

## What makes it agent-native

- **Router before reader.** `bastion route` returns the mode, workflow stages, deliverables, 3 initial skills and a context plan in ~400 tokens. The agent never scans the catalog.
- **Two-skill budget.** `bastion get <id> --max-chars 18000` returns a chunked, resumable skill document. Hard cap per stage: two skills.
- **State files, not chat memory.** Targets go to `.bastion/targets.json`, durable findings to `.bastion/findings.jsonl`, evidence to `.bastion/evidence/`. Any new session resumes from disk.
- **Evidence gate.** A finding enters the ledger only with a request, a response snippet, an evidence path and a reproducible payload. A hypothesis is labeled `hypothesis`, never `verified`.
- **Stage contract.** Every workflow runs S0→S4: scope/assets → map → sweep → chain → evidence/report. No stage skips to "report".
- **6 modes, one lifecycle.** Red, blue, purple, white-box, black-box, grey-box. The mode changes stance and emphasis; the workflow engine and evidence gate stay identical.

---

## Architecture

```
Agent / DSH 0.3 session
        │
        ▼
  bastion route ──► mode + workflow + stages + deliverables
        │                 + 3 initial skills + context plan
        ▼
  bastion get ─────► one skill, 18k chars, offset/nextOffset
        │
        ▼
  execute stage ──► tool output ─► extract fields ─► evidence file
        │
        ▼
  .bastion/findings.jsonl  ──► report / next stage / resume
```

### Layers

| Layer | Artifact | Purpose |
|---|---|---|
| L0 Intent | `workflows.json → modes` | Select stance: red / blue / purple / white-box / black-box / grey-box |
| L1 Workflow | `workflows.json → workflows` | 11 engagement playbooks with stages, skill pools and deliverables |
| L2 Skills | `skills/index.json`, `skills/library/**` | 48 markdown skill documents, hash-indexed with sizes and source metadata |
| L3 Execution | `lib/security.mjs`, `bin/bastion.mjs` | Pure-function router, search, resolver, chunked reader, validator |
| L4 State | `.bastion/targets.json`, `.bastion/findings.jsonl` | Durable targets, findings, evidence paths, next actions |
| L5 Report | `deliverables` per workflow | Reproducible findings, chain, impact and remediation |

Full design notes: [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## Quickstart

```bash
git clone https://github.com/0xTaoZ/bastion-security.git
cd bastion-security

# 1. verify the library
node bin/bastion.mjs validate
# {"ok":true,"skills":48,"workflows":11,"modes":6,...}

# 2. route a task (the agent's first command, every time)
node bin/bastion.mjs route --task "web pentest: JWT auth bypass on api.target.test" --mode red

# 3. fetch one skill, capped
node bin/bastion.mjs get cbh-hunt-jwt-crypto --max-chars 18000

# 4. search or list
node bin/bastion.mjs search "file upload"
node bin/bastion.mjs list
```

No dependencies. Node ≥ 20. The CLI is ESM and has no build step.

### DSH 0.3 integration

BASTION is designed as a standalone repo any DSH 0.3 session can read:

1. Read [`llms.txt`](llms.txt) or this README once.
2. Follow [`AGENTS.md`](AGENTS.md) — route → get → execute → evidence.
3. Optionally point DSH at the repo directory and let the agent run `node bin/bastion.mjs` via bash.

The repository is self-contained: `skills/`, `workflows.json`, `docs/`, licenses and tests. No host patch, no daemon, no network call.

---

## Workflows

| id | Title | Modes | Skill pool |
|---|---|---|---:|
| `web-blackbox` | Web / API external engagement | red, black-box | 24 |
| `code-audit-whitebox` | White-box source audit | white-box, red | 12 |
| `network-ad` | Internal network / Active Directory | red, grey-box | 9 |
| `cloud` | Cloud / Kubernetes / container | red, grey-box, white-box | 5 |
| `mobile` | Mobile / mini-program reverse | red, white-box, black-box | 6 |
| `llm-redteam` | LLM / agent red team | red, black-box | 6 |
| `purple` | Purple team / atomic / ATT&CK | purple, red, blue | 8 |
| `blue` | Blue team / detection / IR | blue | 7 |
| `osint` | OSINT / footprint | black-box, red | 5 |
| `binary` | Binary / crack / game / kernel | red, white-box | 3 |
| `generic-build` | Direct build / general lane | red, black-box | 3 |

Each workflow declares stages, deliverables and a skill pool. `route` returns the best match, three alternates, and the initial skills to load.

## Modes

| Mode | Stance |
|---|---|
| `red` | Goal-driven offense: recon → map → exploit → prove → impact |
| `blue` | Detection engineering, triage, incident response, hardening |
| `purple` | Atomic validation, ATT&CK mapping, detection↔action loops |
| `white-box` | Source-driven audit, taint and data-flow reasoning |
| `black-box` | External-only observation, no credentials, no source |
| `grey-box` | Authenticated internal view, limited knowledge |

## Skill library

48 skills, all plain `SKILL.md` documents with YAML front-matter.

| Source | Count | License | Upstream |
|---|---:|---|---|
| `cbh` Claude-BugHunter skills | 33 | MIT | [elementalsouls/Claude-BugHunter](https://github.com/elementalsouls/Claude-BugHunter) |
| `acs` Anthropic Cybersecurity Skills | 15 | Apache-2.0 | [mukul975/Anthropic-Cybersecurity-Skills](https://github.com/mukul975/Anthropic-Cybersecurity-Skills) |

Coverage includes web/API, SQLi, XSS, SSRF, IDOR, auth bypass, JWT/OAuth, file upload, business logic, RCE, deserialization, cloud/K8s, network/AD, mobile, binary, LLM red team, OSINT, purple and blue-team workflows.

Each entry in `skills/index.json` carries `id, name, source, license, path, chars, description`. The full upstream license texts are in [`licenses/`](licenses/) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

```bash
node bin/bastion.mjs search "privilege escalation"
node bin/bastion.mjs get acs-performing-web-application-penetration-test --max-chars 12000
```

## Context planner

The default context plan:

| Item | Budget |
|---|---|
| System prompt | 24,000 chars |
| Route result | 4,000 chars |
| Skills per stage | 18,000 chars, max 2 |
| Recent raw tool outputs kept | 3 |
| Compact threshold | 60,000 tokens |
| State files | `.bastion/targets.json`, `.bastion/findings.jsonl`, `.bastion/evidence/` |

Rules enforced by the plan:

1. Route before loading anything.
2. At most two skills per stage; fetch the next chunk with `--offset`.
3. After a stage, write durable facts to the ledger; keep only the last 3 raw tool outputs.
4. Tool output over 6,000 chars: extract fields, quote one line, discard the rest.
5. No skill match: fall back to `ARCHITECTURE.md` plus `search`.

## Evidence ledger

`/.bastion/findings.jsonl` — one JSON object per line:

```json
{
  "ts": "2026-12-15T08:00:00Z",
  "target": "api.target.test",
  "stage": "S2",
  "category": "auth",
  "title": "JWT alg:none accepted on /api/me",
  "severity": "high",
  "confidence": "verified",
  "payload": "eyJhbGciOiJub25lIn0...",
  "request": "GET /api/me HTTP/1.1\\nAuthorization: Bearer ...",
  "response": "HTTP/1.1 200 OK\\n{\\"id\\":1,\\"role\\":\\"admin\\"}",
  "evidence": ".bastion/evidence/jwt-none-200.txt",
  "status": "confirmed",
  "next": "check same token on /api/admin"
}
```

- `confidence`: `hypothesis` → `candidate` → `verified`.
- A record without `request`, `response` and `evidence` cannot be `verified`.
- Deduplicate on `target + category + title`.

## Validation

```bash
node bin/bastion.mjs validate
npm test
```

`validate` checks all 48 skill paths exist and the index count matches. `npm test` covers routing, mode selection, search, unqualified id resolution, chunked reads and state paths.

## Output contract

Every workflow ends with the same five sections:

1. **Targets** — asset table (host / IP / service / stack).
2. **Map** — attack surface and path.
3. **Findings** — verified, with exact request/response and evidence path.
4. **Chain** — shortest reproducible path to the objective.
5. **Impact & next** — blast radius, remediation, open actions.

No findings section without artifacts. No chain without a score or verification step.

## License

BASTION code and documentation: MIT. Bundled skills retain their upstream licenses (MIT and Apache-2.0). See [`LICENSE`](LICENSE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Built by [0xTaoZ](https://github.com/0xTaoZ). Star the repo if the architecture saves you tokens.
