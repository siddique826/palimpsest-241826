const { login } = require("./rehearsal.cjs"),
  os = require("os"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const base = process.env.BASE_URL || "http://127.0.0.1:3000",
  mode = process.argv[2] || "healthy",
  tag = mode + "-" + Date.now();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const token = await login("curator"),
    headers = {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    };
  const get = async (path) => {
    const res = await fetch(base + "/api/folio/" + path, { headers });
    if (!res.ok) throw Error("GET " + res.status);
    return res.json();
  };
  const original = await get(process.env.READ_ID || "flood");
  const read = process.env.READ_ID || "flood";
  const raw = [],
    startTime = new Date().toISOString();
  let seed = 241826;
  const tasks = Array.from({ length: 1000 }, (_, i) => ({
    i,
    write: i % 8 === 0,
    rnd: (seed = (seed * 16807) % 2147483647),
  }));
  for (let i = 999; i > 0; i--) {
    let j = tasks[i].rnd % (i + 1);
    [tasks[i], tasks[j]] = [tasks[j], tasks[i]];
  }
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      for (let i = 0; i < 5; i++) await get(read);
    }),
  );
  async function send(task) {
    const { i, write } = task,
      id = write ? tag + "-" + i : read,
      key = write ? "open-" + i : undefined;
    const options = {
      headers,
      method: write ? "POST" : "GET",
      body: write
        ? JSON.stringify({ version: 0, action: "open", key })
        : undefined,
      signal: AbortSignal.timeout(4500),
    };
    const at = new Date().toISOString(),
      t = performance.now();
    try {
      const r = await fetch(base + "/api/folio/" + id, options),
        b = await r.text(),
        ms = performance.now() - t;
      let data;
      try {
        data = JSON.parse(b);
      } catch {}
      return {
        i,
        id,
        key,
        at,
        ms,
        status: r.status,
        ok:
          r.ok &&
          data?.id === id &&
          data.version === (write ? 1 : original.version),
        node: r.headers.get("x-node"),
        request: r.headers.get("x-request-id"),
        cache: r.headers.get("x-cache"),
      };
    } catch (e) {
      return {
        i,
        id,
        key,
        at,
        ms: performance.now() - t,
        status: 0,
        ok: false,
        error: e.name,
      };
    }
  }
  const t = performance.now();
  let k = 0;
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      while (k < tasks.length) {
        const x = tasks[k++];
        raw.push(await send(x));
        if (process.env.PACE) await wait(Number(process.env.PACE));
      }
    }),
  );
  const seconds = (performance.now() - t) / 1000;
  const endTime = new Date().toISOString();
  const stats = (a) => {
    const d = a
      .filter((x) => x.ok)
      .map((x) => x.ms)
      .sort((a, b) => a - b);
    return {
      count: a.length,
      success: d.length,
      p50: d[Math.ceil(d.length * 0.5) - 1],
      p95: d[Math.ceil(d.length * 0.95) - 1],
    };
  };
  const failures = raw.filter((x) => !x.ok);
  const summary = {
    tag,
    seed: 241826,
    startTime,
    endTime,
    hardware: [os.cpus()[0].model, os.availableParallelism(), os.totalmem()],
    bytes: Buffer.byteLength(JSON.stringify(original)),
    seconds,
    perSecond: 1000 / seconds,
    all: stats(raw),
    reads: stats(raw.filter((x) => !x.key)),
    writes: stats(raw.filter((x) => x.key)),
    deliberateConflicts: 0,
    timeouts: failures.filter((x) => x.error === "TimeoutError").length,
    errors: failures.length,
    nodes: raw.reduce((d, x) => {
      d[x.node] = (d[x.node] || 0) + 1;
      return d;
    }, {}),
  };
  fs.mkdirSync("evidence", { recursive: true });
  const save = () =>
    fs.writeFileSync(
      "evidence/" + mode + ".json",
      JSON.stringify({ summary, raw }),
    );
  save();
  let committed = 0;
  const unknown = [];
  for (const x of raw.filter((x) => x.key)) {
    const rows = await get(x.id + "/events");
    const accepted = rows.filter((e) => e.key === x.key);
    if (accepted.length === 1) committed++;
    if (!x.ok) unknown.push({ key: x.key, count: accepted.length });
    if (x.ok) assert.equal(accepted.length, 1);
    assert.ok(rows.length <= 1);
  }
  Object.assign(summary, { committed, unknown });
  save();
  console.log(summary);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
