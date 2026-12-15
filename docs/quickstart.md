# BASTION quickstart for agents

1. `node bin/bastion.mjs validate`
2. `node bin/bastion.mjs route --task "<task>" --mode red`
3. Read `workflow.stages` and load up to two `initialSkills` with `get <id> --max-chars 18000`.
4. Execute stage S0; write targets to `.bastion/targets.json`.
5. After each stage append a finding line to `.bastion/findings.jsonl`; save raw evidence to `.bastion/evidence/`.
6. Continue S1→S4; keep only the last three raw tool outputs in context.
7. Report: Targets → Map → Findings → Chain → Impact & next.

A full worked example (red web engagement ledger) is in `ARCHITECTURE.md`.
