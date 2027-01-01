const { opening, view, decide, validateCommand } = require("../dist/folio");
const equal = (a, b) =>
  require("node:util").isDeepStrictEqual(JSON.parse(JSON.stringify(a)), b);
const raw = JSON.parse(require("node:fs").readFileSync(process.argv[2]));
const rows = raw.events || raw;
const at = Number(process.argv[3] ?? rows.length);
if (!Number.isInteger(at) || at < 0 || at > rows.length)
  throw Error("Invalid version");
const id = raw.id || rows[0]?.folio;
let s = opening(raw.source || rows[0]?.snapshot.source);
const keys = new Set();
for (const [i, e] of rows.slice(0, at).entries()) {
  try {
    if (
      e.version !== i + 1 ||
      e.folio !== id ||
      e.key !== e.command.key ||
      keys.has(e.key)
    )
      throw Error("Identity or order");
    keys.add(e.key);
    s = decide(s, e.command, e.actor);
    if (
      !equal(s, e.snapshot) ||
      (e.response && !equal(view(s, id), e.response))
    )
      throw Error("Stored state or response differs");
  } catch (err) {
    throw Error("First divergence v" + (i + 1) + " " + err.message);
  }
}
const result = view(s, id);
if (raw.state && at === rows.length && !equal(raw.state, result))
  throw Error("Export differs at v" + at);
console.log(JSON.stringify(result, null, 2));
