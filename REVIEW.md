# Local board • CS301L • Siddique Akbar • 241826

| Item / owner | User outcome and acceptance | Depends on | Branch commit | Review |
| --- | --- | --- | --- | --- |
| ARC-1 / 241826 | A historian can defend each decision. Enumerate 32 opening arrangements, reject illegal seams, preserve all version cuts and match independent proofs. | starter 5f262dc | ed166d5 | Checked, oracle and replay |
| ARC-2 / 241826 | A desk operator can open, examine, correct and publish. A link to v3 remains at v3 through login. | ARC-1 | c91436c | Checked, Chromium |
| ARC-3 / 241826 | The next client can read through either node and after a failure. Both runs reconcile 125 accepted keys. | ARC-1, ARC-2 | 741b833 | Checked locally, remote promotion pending |
| ARC-4 / 241826 | The examiner can inspect one ZIP and repeat all local checks. | ARC-3 | avar-v2 | Local release, no external review |

All items used feature/hearing. ARC-1 moved from baseline diagnosis to implementation, comparison and local review. The branch was merged locally. The board records the intended student owner, not an assertion of independent authorship. No GitHub PR, external reviewer, published image or remote approval exists. Before remote promotion create a private origin, push starter as the baseline, open the feature branch for actual review, require the verification job and record the resulting PR, digest and protected approval through the course channel.

**Definition of done.** An item must demonstrate its acceptance example, negative cases, a clean build, review of underlying assumptions and repeatable operations. Deployment work additionally requires a tested immutable digest, protected promotion and recovery. That last gate remains open.

## Reproduction and decisions

- The starter coupled admissibility to card count. Check out starter in a separate copy, build it and evaluate require('./dist/evidence').analyse([]).total. Baseline evidence shows 24. Disagreement within one filing box must count once, so a Set of distinct box identifiers yields 32. A per-card interpretation would change the conclusion. Revisit only if the catalogue defines independent card errors.
- The old depth limit, averaging and cardinality-only memo key gave T2 a false zero worst case. Exact remaining evidence, remaining tests, budget and blank status distinguish equivalent-sized pools. The unpruned independent tree confirms T6, worst 6. Keep exhaustive search for these constrained catalogues. For substantially larger pools, measure memory and consider counting by answer signatures before changing the definition of physical identity.
- A blank T4 previously left T2 available. A consumed patch is unavailable regardless of the transcript. The regression test checks N1 immediately while pending and after a blank. A shared-patch counterfactual is recorded in the report.
- Training used gap/25 while prediction used gap/20. The held-out mean squared error in data/evaluation.json agrees with scripts/evaluate.cjs and the API probe after using the training transformation. A distribution shift or poorer development calibration would justify a different model.
- A cache keyed by folio alone could answer v3 with v7. Read the authoritative head and use immutable cut-specific keys. This costs one database lookup per hit but prevents stale live reads after lost invalidation. Revisit if measured head reads dominate latency. See cache.ndjson and redis-down.ndjson.
- The original duplicate handling checked action alone and returned the latest state. Compare all validated inputs and return the journaled response. Race different keys and repeat the identical command through separate nodes. See postgres.tap.
- The first browser test exposed an empty comparison pin treated as a second row. Guard the missing pin. Three repeat journeys passed. A second issue was a hidden supersession reason. The ledger now shows the actor, replaced event and reason together. This was verified by automation only. A separate human observation is still required.

## Significant AI assistance

ChatGPT assisted with reading the brief, implementing and reviewing the solver, UI, services, test harness, deployment configuration and report. Evidence took precedence over proposed results. The independent column-pair enumerator and uncached tree checked the main algorithm. PostgreSQL and Redis tests checked cross-process behaviour. The Chromium run caught a rendering bug. A replay failure at v5 exposed a difference between missing JSON fields and undefined in memory. Compare JSON-normalized snapshots without discarding persisted fields. A rejected startup was checked by restoring the known process configuration. It is not evidence of a Docker image rollback. The candidate must personally inspect the changes and perform the viva.

## Practical defence rehearsal

1. In the UI change a tray label in web/main.jsx, rebuild with npm run build, refresh and inspect at phone width. Trace an exchange from the controlled draft to POST /check at a pinned version. It never writes a decision.
2. Copy data/flood.json to data/demo.json. Change a cost or shared patch, then use COLLECTION=demo and a fresh DB_FILE. Predict the affordable set, inspect /plan and explain how a blank consumes the site. Revert the change and repeat the oracle test.
3. Trace a correction from the examiner through the guard, DTO, Ledger.apply, decide, snapshot and versioned read. Compare the previous and current L3 without deleting evidence. Show the response request ID and locate it in the journal.
