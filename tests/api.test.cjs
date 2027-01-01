const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  path = require("path"),
  os = require("os");
let child,
  tokens = {},
  folder;
const url = process.env.INTEGRATION_URL || "http://127.0.0.1:33391",
  other = process.env.SECOND_URL || url;
const name = "check-" + Date.now(),
  p = "/api/folio/" + name;
async function call(route, body, actor = "curator", base = url) {
  const r = await fetch(base + route, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + tokens[actor],
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json(),
    cache: r.headers.get("x-cache"),
  };
}
const open = { action: "open", key: "k1", version: 0 };
before(async () => {
  if (!process.env.INTEGRATION_URL) {
    for (const role of ["CURATOR", "EXAMINER", "HISTORIAN"])
      process.env[role + "_PASSWORD"] = require("node:crypto")
        .randomBytes(24)
        .toString("hex");
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "avar-"));
    child = require("child_process").spawn(process.execPath, ["dist/main.js"], {
      env: {
        ...process.env,
        PORT: "33391",
        DATABASE_URL: "",
        REDIS_URL: "",
        COLLECTION: "flood",
        DB_FILE: path.join(folder, "a.sqlite"),
      },
      stdio: "ignore",
    });
  }
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(url + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((r) => setTimeout(r, 150));
  }
  for (const name of ["curator", "historian", "examiner"])
    tokens[name] = (
      await call("/login", {
        name,
        password: process.env[name.toUpperCase() + "_PASSWORD"],
      })
    ).data.token;
});
after(() => {
  if (child) {
    child.kill();
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
const code = (title, status, fn) =>
  test(title, async () => assert.equal((await fn()).status, status));
code("no token", 401, () => call(p, null, "guest"));
code("wrong desk", 403, () => call(p, open, "examiner"));
code("unknown field", 400, () => call(p, { ...open, actor: "curator" }));
code("irrelevant field", 400, () => call(p, { ...open, answer: "yes" }));
code("bad version", 400, () => call(p + "?at=oops"));
code("missing publication", 400, () => call(p + "?at=1"));
code("legitimate open", 201, () => call(p, open));
code("stale write", 409, () => call(p, { ...open, key: "new" }));
const auth = { action: "authorise", key: "k2", test: "T4", version: 1 };
code("replica authorises", 201, () => call(p, auth, "curator", other));
code("reused key changed input", 409, () => call(p, { ...auth, test: "T3" }));
test("original response survives advancement", async () =>
  assert.equal((await call(p, open)).data.version, 1));
test("history and live stay isolated", async () => {
  for (const i of [2, 1, 0, 2])
    assert.equal(
      (await call(p + "?at=" + i, null, "curator", i % 2 ? url : other)).data
        .version,
      i,
    );
});
test("journal retains exactly two accepts", async () =>
  assert.equal((await call(p + "/events")).data.length, 2));
test("simultaneous opening different keys", async () => {
  const r = await Promise.all([
    call(p + "r", open),
    call(p + "r", { ...open, key: "parallel" }, "curator", other),
  ]);
  assert.deepEqual(r.map((x) => x.status).sort(), [201, 409]);
});
test("parallel retries commit once", async () => {
  const r = await Promise.all([
    call(p + "s", open),
    call(p + "s", open, "curator", other),
  ]);
  assert.deepEqual(
    r.map((x) => x.status),
    [201, 201],
  );
  assert.equal((await call(p + "s/events")).data.length, 1);
});
test("runtime probability agrees", async () =>
  assert.equal(
    (await call("/api/collection")).data.probe,
    require("../dist/evidence").probability({ ink: 45, fibres: 70, gap: 8 }),
  ));
