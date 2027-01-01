const { Client } = require("pg"),
  assert = require("node:assert/strict");
async function run() {
  const [a, b] = [1, 2].map(
    () => new Client({ connectionString: process.env.DATABASE_URL }),
  );
  await Promise.all([a.connect(), b.connect()]);
  const lock = (db, id) =>
    db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [id]);
  const out = {};
  try {
    await a.query("BEGIN");
    await lock(a, "lock-a");
    await b.query("BEGIN;SET LOCAL lock_timeout='250ms'");
    const t = performance.now();
    await lock(b, "lock-b");
    out.otherMs = performance.now() - t;
    await assert.rejects(lock(b, "lock-a"), (e) => {
      out.sqlstate = e.code;
      out.waitMs = performance.now() - t;
      return e.code === "55P03";
    });
    await b.query("rollback");
    await a.query("commit");
    await lock(b, "lock-a");
    out.recovered = true;
    await a.query("begin");
    await a.query(
      "INSERT INTO folio(id,state) SELECT 'plan-'||i,'{}' FROM generate_series(1,10000) i",
    );
    await a.query(
      `INSERT INTO decision(folio,version,actor,key,command,snapshot,"at") SELECT 'plan-'||i,1,'curator','k','{}','{}','sample' FROM generate_series(1,10000) i`,
    );
    await a.query("ANALYZE decision");
    out.plan = (
      await a.query(
        "EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM decision WHERE folio='plan-7100' ORDER BY version",
      )
    ).rows;
    await a.query("rollback");
    await assert.rejects(
      a.query("UPDATE decision SET actor='curator' WHERE false"),
      /Append only/,
    );
    console.log(JSON.stringify(out, null, 2));
  } finally {
    await a.end();
    await b.end();
  }
}
run();
