const { login } = require("./rehearsal.cjs"),
  assert = require("node:assert/strict");
async function run() {
  const token = await login("curator"),
    id = "cache-" + Date.now(),
    headers = {
      authorization: "Bearer " + token,
      "content-type": "application/json",
    };
  async function read(port, path, body) {
    const r = await fetch("http://127.0.0.1:" + port + "/api/folio/" + path, {
      headers,
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    const s = await r.json();
    assert.ok(r.ok);
    console.log(
      JSON.stringify({
        id: s.id,
        version: s.version,
        phase: s.phase,
        request: r.headers.get("x-request-id"),
        cache: r.headers.get("x-cache"),
        node: r.headers.get("x-node"),
      }),
    );
    return s;
  }
  await read(3201, id);
  await read(3202, id);
  await read(3201, id, { action: "open", key: "first", version: 0 });
  assert.equal((await read(3202, id)).version, 1);
  const f = await read(3201, "flood?at=7");
  await read(3202, "flood?at=3");
  assert.deepEqual(f, await read(3202, "flood?at=7"));
}
run();
