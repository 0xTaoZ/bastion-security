# BASTION — agent operating contract

You are in an agent-native security architecture repo. Read `llms.txt` first, then follow this contract.

## First three commands

```bash
node bin/bastion.mjs validate
node bin/bastion.mjs route --task "<your task>" --mode red
node bin/bastion.mjs get <skill-id> --max-chars 18000
```

## Rules

1. **Route before loading.** Never read the full skill catalog or the full library into context.
2. **Two skills per stage, maximum.** Fetch one chunk at a time with `get --max-chars 18000`; use `--offset` for the next chunk only if the stage needs it.
3. **Execute the stage.** Run the probe/command/payload, then extract only the fields that matter.
4. **Write the ledger.** Append durable facts to `.bastion/findings.jsonl`; targets to `.bastion/targets.json`; evidence to `.bastion/evidence/`.
5. **Keep three raw outputs.** Older tool output is discarded after its facts are in the ledger.
6. **Evidence gate.** `verified` requires `request`, `response`, `evidence`, `payload`. Anything else is `hypothesis` or `candidate`.
7. **No mode drift.** The `route` result fixes the mode and workflow; change mode only with an explicit `route --mode`.
8. **No skill match.** Use `ARCHITECTURE.md` plus `search` with shorter or alternate terms.
9. **Deliverable order.** Targets → Map → Findings → Chain → Impact & next.
10. **State survives sessions.** Resume from `.bastion/` files; never rely on earlier chat text.

## Ledger format

See `ARCHITECTURE.md § L4 — State and evidence`. One JSON object per line, append-only.

## Commands

```
node bin/bastion.mjs route --task "<task>" [--mode red|blue|purple|white-box|black-box|grey-box]
node bin/bastion.mjs search "<query>" [--limit 8]
node bin/bastion.mjs get <skill-id> [--max-chars 18000] [--offset 0] [--raw]
node bin/bastion.mjs list
node bin/bastion.mjs validate
```
