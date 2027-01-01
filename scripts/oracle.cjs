// Independent column-pair enumeration. Does not import production code.
const fs = require("node:fs");
function enumerate(c) {
  const out = [],
    l = c.length;
  function visit(top, bottom, remaining) {
    const k = top.length;
    if (k === l) {
      const places = new Map();
      for (const [i, line] of [top, bottom].entries())
        line.forEach((t, j) => places.set(t.id, { i, j, flip: t.flip }));
      function answer(rule) {
        const x = places.get(rule.a),
          y = places.get(rule.b);
        switch (rule.kind) {
          case "turned":
            return x.flip;
          case "upper":
            return !x.i;
          case "before":
            return x.i === y.i && x.j < y.j;
          case "same":
            return x.i === y.i;
        }
      }
      const wrong = c.cards.filter((x) => answer(x) !== x.yes);
      if (new Set(wrong.map((x) => x.box)).size > c.allowance) return;
      const key = [top, bottom]
        .map((r) => r.map((t) => t.id + (t.flip ? "-" : "+")).join("."))
        .join("/");
      out.push({
        key,
        d: places.get("N").i === places.get("Q").i,
        a: Object.fromEntries(
          c.tests.map((t) => [t.id, answer(t) ? "yes" : "no"]),
        ),
      });
      return;
    }
    function choices(line, head) {
      return remaining
        .filter((x) => x.slots.includes(k) && (k || x.id === head))
        .flatMap((x) =>
          (x.turn ? [true, false] : [false]).map((flip) => ({
            id: x.id,
            flip,
            edge: flip ? [...x.marks].reverse().join("") : x.marks,
          })),
        )
        .filter((t) => {
          const [a, b] = t.edge,
            prev = line.at(-1)?.edge[1];
          return (
            (k
              ? !/[$^]/.test(a) && (a === "?" || prev === "?" || a === prev)
              : a === "^") && (k === l - 1 ? b === "$" : !/[$^]/.test(b))
          );
        });
    }
    const low = choices(bottom, "B");
    for (const x of choices(top, "A"))
      for (const y of low)
        if (x.id !== y.id)
          visit(
            [...top, x],
            [...bottom, y],
            remaining.filter((t) => t.id !== x.id && t.id !== y.id),
          );
  }
  visit([], [], c.fragments);
  return out;
}
const filter = (all, rs) =>
  all.filter((w) =>
    rs.every((r) => r.answer === "blank" || w.a[r.test] === r.answer),
  );
function proof(c, rs) {
  const all = enumerate(c),
    a = filter(all, rs),
    count = a.filter((w) => w.d).length;
  const status = (z) =>
    !z.length
      ? "Conflict"
      : z.every((w) => w.d)
        ? "Denied"
        : z.some((w) => w.d)
          ? "Disputed"
          : "Affirmed";
  const r = rs
    .filter((x) => x.answer !== "blank")
    .sort((a, b) => (a.test < b.test ? -1 : 1));
  const sets = Array.from({ length: 2 ** r.length }, (_, i) =>
    r.filter((_, j) => i & (1 << j)),
  ).sort(
    (x, y) =>
      x.length - y.length ||
      Buffer.compare(
        Buffer.from(x.map((x) => x.test).join("\0")),
        Buffer.from(y.map((x) => x.test).join("\0")),
      ),
  );
  const v = status(a);
  return {
    total: a.length,
    denials: count,
    affirmations: a.length - count,
    verdict: v,
    basis:
      v === "Disputed"
        ? null
        : sets.find((z) => status(filter(all, z)) === v).map((x) => x.test),
    withdrawal:
      v === "Conflict"
        ? (sets
            .find(
              (z) =>
                filter(
                  all,
                  r.filter((t) => !z.includes(t)),
                ).length,
            )
            ?.map((x) => x.test) ?? null)
        : null,
    witnesses: [a.find((x) => x.d)?.key, a.find((x) => !x.d)?.key].filter(
      Boolean,
    ),
  };
}
function tree(c, cheap = false) {
  const initial = enumerate(c),
    seen = new Set();
  let nodes = 0;
  const t0 = performance.now();
  function recurse(a, used, credits, blank) {
    nodes++;
    seen.add(
      JSON.stringify([a.map((v) => v.key), [...used].sort(), credits, blank]),
    );
    const d = a.reduce((n, x) => n + Number(x.d), 0),
      p = d * (a.length - d);
    const list = [{ id: "STOP", worst: p, mean: p, cost: 0 }];
    if (!p) return list;
    const tests = c.tests
      .filter(
        (t) => t.cost <= credits && t.patches.every((x) => !used.includes(x)),
      )
      .sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1));
    for (const t of cheap ? tests.slice(0, 1) : tests) {
      const x = { id: t.id, worst: 0, mean: 0, cost: t.cost };
      for (const answer of ["yes", "no", ...(blank ? ["blank"] : [])]) {
        const b =
          answer === "blank" ? a : a.filter((y) => y.a[t.id] === answer);
        if (!b.length) continue;
        const fraction =
          answer === "blank"
            ? 1 / 5
            : (b.length / a.length) * (blank ? 4 / 5 : 1);
        const best = recurse(
          b,
          [...used, ...t.patches],
          credits - t.cost,
          blank && answer !== "blank",
        )[0];
        x.worst = Math.max(x.worst, best.worst);
        x.cost += best.cost * fraction;
        x.mean += best.mean * fraction;
      }
      list.push(x);
    }
    if (cheap && tests.length) return list.slice(1);
    return list.sort((a, b) => {
      for (const key of ["worst", "mean", "cost"])
        if (Math.abs(a[key] - b[key]) > 1e-9) return a[key] - b[key];
      return a.id === "STOP" || (b.id !== "STOP" && a.id < b.id) ? -1 : 1;
    });
  }
  const choices = recurse(initial, [], c.budget, true);
  return { choices, nodes, distinct: seen.size, ms: performance.now() - t0 };
}
module.exports = { enumerate, filter, proof, tree };
if (require.main === module) {
  const input = JSON.parse(fs.readFileSync(process.argv[2])),
    events = input.events || input;
  const n = Number(process.argv[3] ?? events.length),
    c = (input.source || events[0].snapshot.source).collection,
    rs = [];
  if (!Number.isInteger(n) || n < 0 || n > events.length)
    throw Error("Unknown version");
  for (const { command: t } of events.slice(0, n)) {
    if (t.action === "record") rs.push({ ...t });
    if (t.action === "revise")
      rs.find((x) => x.test === t.test).answer = t.answer;
  }
  console.log(JSON.stringify(proof(c, rs), null, 2));
}
