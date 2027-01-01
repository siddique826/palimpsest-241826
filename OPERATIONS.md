# Palimpsest • 241826 • operation and evidence

The PDF explains the result. The source is ready to build in this directory. The optional history.bundle contains a private, local Git history without the PDF or generated manifest. To inspect it use git clone history.bundle review, then git -C review checkout avar-v2. The supplied starter is tagged starter. No remote account was connected.

## First hearing

Use Node 24. Run setup once to create private random credentials. Open .env locally for the three role passwords. Keep this file private.

    node scripts/setup.cjs
    npm ci
    npm run check
    npm run build
    npm test
    npm start

    node --env-file=.env scripts/field.cjs data/hearing.json hearing
    node scripts/replay.cjs exports/hearing.json 3
    node scripts/oracle.cjs exports/hearing.json 5
    node scripts/replay.cjs exports/hearing.json 7

Visit http://127.0.0.1:3000/#/ledger?id=hearing&at=3 after the commands. The ledger lists subsequent corrections to support discovery. The selected finding, physical check, resources, export and model stay pinned. Select Live to follow new decisions. A new run needs a new ID. For a manual demonstration use a fresh folio, select Inspections, open, authorise T4, switch to examiner, record yes, switch to curator, authorise T5, record no as examiner, submit as curator and publish as historian. Choose Journal to print or export. In Reading table pin a candidate, change the selection, or compare opposites. Exchange two strips using the position selectors and reverse an eligible strip. A rejected order preserves the draft.

## Change the collection

With the Windows ASH.cmd process running use a new PowerShell window.

    $env:BASE_URL="http://127.0.0.1:3002"
    node --env-file=.env scripts/field.cjs data/appeal.json appeal
    node scripts/replay.cjs exports/appeal.json 7
    node scripts/oracle.cjs exports/appeal.json 8
    node scripts/replay.cjs exports/appeal.json 10

Use http://127.0.0.1:3002/#/ledger?id=appeal&at=7 then select v8. The L3 reason is on v8. The export includes opening inputs and validated decisions through the selected cut. Inspect evidence/appeal.json directly to avoid creating new records. A changed assessment file belongs in data/NAME.json. Set COLLECTION to NAME without the extension and choose a fresh DB_FILE or isolated Postgres database. Identifiers use letters, digits or underscores. Keep named fragments A, B, W, Q and N. Invalid inputs stop startup. Search is exhaustive, so a very permissive catalogue can be much slower than the supplied slot-constrained examples.

## Model, evidence and tests

    npm run train
    npm run evaluate
    node scripts/report.cjs
    node scripts/oracle.cjs evidence/flood.json 5
    node scripts/oracle.cjs evidence/appeal.json 7
    node scripts/replay.cjs evidence/appeal.json 8

Train on a working copy. Training regenerates model.json and evaluation.json. Restart the server and open a fresh ID. Existing records use frozen inputs. Compare GET /api/collection probe with the evaluation test. scripts/report.cjs checks both archives, recomputes policies, independent proofs and blank alternatives, and writes timing-dependent audits. The oracle enumerates two strips per column, checks cards only at the leaves and searches all reading subsets. It does not import the domain engine. The browser tests require local Chromium or Chrome. For example on Linux with the server running on port 3000 use the following.

    npm install --prefix ../browser-tools playwright-core@1.57.0
    NODE_PATH="$PWD/../browser-tools/node_modules" CHROME_BIN=/usr/bin/google-chrome node scripts/browser.cjs

The evidence screenshots and timings are from the supplied synthetic data. UI automation supplied three journeys. Independent user feedback was unavailable and is not simulated.

## REST contract

POST /login takes name and password. Other operations below require Authorization with a Bearer token. GET /api/collection returns the current catalogue and model. GET /api/folio/ID returns a snapshot. Suffixes /analysis, /plan, /events supply evidence, policy and ordered accepted records. POST /check on that same folio path takes a key containing the complete physical order. The snapshot, analysis, plan and check endpoints accept an optional nonnegative integer at. GET /analysis supports omit=ID, allowance=N and model=constant. Previews are read-only. A hypothetical omission tests the logical effect of a blank. It does not entitle the user to spend a second blank.

POST /api/folio/ID takes key, version and action. Only authorise adds test, record adds test and answer, revise adds test, answer and reason. Open, submit and publish have no extra fields. Use the actual lower-case actions. A retry must preserve every value and the authenticated identity. Responses include X-Request-Id, X-Node and for commands X-Decision and X-Version. Inspect the request ID in browser response headers and match it with the journal entry and structured logs. No authorization headers are logged. Use the Postman collection and local environment together. Fill the role and private password locally and sign in again after each change of role. Follow the hearing in order. Clear variables before sharing.

## Network deployment and upgrade

Use a clean Compose v2 project and the commands in README.md. The image includes the client, server and data. Use one image for east and west. Container ports are internal except the loopback proxy and monitoring ports. For an existing database create a backup, retain its original data/model and run the following before the new APIs start. The initial profile loads both migrations on a fresh volume. Older v1 rows lack original model provenance. They rely on retaining the original input files until migrated. Exact historical reproduction is demonstrated for v2 records.

    docker compose up -d --wait db
    docker compose exec -T db pg_dump -Fc -U evidence evidence > ../backup.dump
    docker compose exec -T db psql -v ON_ERROR_STOP=1 -U evidence -d evidence < ops/002_history.sql
    docker compose up -d --no-build --wait
    curl -fsS http://127.0.0.1:8080/health
    BASE_URL=http://127.0.0.1:8080 node --env-file=.env scripts/rehearsal.cjs
    INTEGRATION_URL=http://127.0.0.1:8080 node --env-file=.env --test tests/api.test.cjs

Use Bash for binary redirection. To restore into an isolated Compose project, copy the configuration and protected environment to a second directory, start only db with a different project name, then restore into a new empty database there. Avoid a collision with other host ports by stopping the original service before exposing the second one.

    docker compose -p recovery up -d --wait db
    docker compose -p recovery exec -T db createdb -U evidence restored
    docker compose -p recovery exec -T db pg_restore --exit-on-error --no-owner -U evidence -d restored < ../backup.dump

For a direct PostgreSQL connection supply DATABASE_URL privately. Run node scripts/locks.cjs in a dedicated database for bounded lock contention and EXPLAIN on 10,000 temporary entries. No synthetic rows remain after rollback. scripts/probe.cjs expects the two native ports 3201 and 3202, an existing flood publication and BASE_URL for login. For Docker use the proxy, observe X-Node, X-Cache, X-Request-Id and request the same cut twice. Restart east and reload the same publication. The journal, original inputs, model and command metadata suffice for replay. Materialized latest state and response accelerate access. Recommendation trees and caches can be regenerated.

## Operations and incident exercise

Run bash ops/drill.sh only on an isolated Flood Compose installation. It creates independent folios and stops one service temporarily. Preserve the bundled evidence first. For a single local run use npm run load, optionally with READ_ID set to an existing folio name. The measured native run used READ_ID=flood and PACE=495 milliseconds per worker between requests. The pacing is included in throughput and excluded from client response times. Prometheus records cumulative buckets and counts. Dashboard rates are windowed. Exact percentiles come from raw client durations, including body receipt. Check evidence/incident.txt, alert.json, recovery.json, requests.ndjson and decisions.ndjson. The original graph uses local addresses 3201 east and 3202 west. The Compose scrape uses service DNS.

LostReplica fires after fewer than two up targets for 6 seconds at 3-second evaluation intervals. Check up, process health, proxy error logs and replica counts. Restore a healthy revision, verify both respond, check the same historical cut and wait for the alert to clear. SlowArchive fires on p95 above 500 ms over 1 minute sustained 30 seconds. Inspect DB lock waits, cache hits, CPU and per-replica latency. Reduce nonessential traffic or restore the known release and confirm a full window below threshold. These alerts cover scrape and latency symptoms. A probe failure alone cannot identify the failed component.

## Release controls

GitHub Actions verifies lockfile install, format, types, client/server build, tests, dependency audit, Trivy scan and authenticated Compose journeys. It saves the tested image once and pushes that artifact by SHA on main. Staging and examination reuse its registry digest on separate runner hosts. Set protected environment approvals, repository packages permission, read-only registry access on the runners, ENABLE_RELEASE and RELEASE_DIR as described in README.md. Record the real run URL and digest after a successful external run. A health revision mismatch or failed rehearsal calls the previous recorded image and SHA. Only run the rollback drill in isolation. Start with a verified active image, pass an intentionally wrong expected revision with a candidate digest, check the script returns failure, and verify the original health SHA plus an existing published journal. No registry deployment or image rollback is claimed by this submission.
