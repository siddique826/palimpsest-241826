const test = require("node:test"),
  assert = require("node:assert/strict");
const { opening, decide, view } = require("../dist/folio"),
  {
    model,
    engine,
    join,
    validate,
    source,
    holds,
    probability,
  } = require("../dist/evidence"),
  o = require("../scripts/oracle.cjs");
const flood = require("../data/flood.json"),
  ash = require("../data/ash.json");
const start = (c, commands) =>
  commands.reduce(
    (s, x) =>
      decide(
        s,
        { ...x, version: s.version },
        ["record", "revise"].includes(x.action)
          ? "examiner"
          : x.action === "publish"
            ? "historian"
            : "curator",
      ),
    opening({ collection: c, model }),
  );
const F = (n) => start(flood, require("../data/hearing.json").slice(0, n)),
  A = (n) => start(ash, require("../data/appeal.json").slice(0, n));
const check = (name, fn) => test(name, () => assert.ok(fn()));
check("unknown excludes margins", () => !join("?", "$") && !join("^", "?"));
check(
  "before is row-local",
  () =>
    !holds([[{ id: "Q" }], [{ id: "N" }]], { kind: "before", a: "Q", b: "N" }),
);
check("box not card count", () => view(F(1)).finding.total === 32);
check(
  "same words have four sentence pairs",
  () => view(F(1)).finding.transcriptions === 4,
);
check(
  "pending costs",
  () => F(2).budget === 3 && !view(F(2)).unused.includes("N1"),
);
const blank = decide(
  F(2),
  { action: "record", test: "T4", answer: "blank", version: 2 },
  "examiner",
);
check(
  "blank still blocks shared site",
  () =>
    !view(blank).available.includes("T2") && view(blank).finding.total === 32,
);
test("second blank refused", () =>
  assert.throws(() =>
    decide(
      { ...F(4), readings: blank.readings },
      { version: 4, action: "record", test: "T5", answer: "blank" },
      "examiner",
    ),
  ));
test("blank revision refused", () =>
  assert.throws(() =>
    decide(
      blank,
      { version: 3, action: "revise", test: "T4", answer: "yes", reason: "x" },
      "examiner",
    ),
  ));
test("same answer refused", () =>
  assert.throws(() =>
    decide(
      F(3),
      { version: 3, action: "revise", test: "T4", answer: "yes", reason: "x" },
      "examiner",
    ),
  ));
test("must have reason", () =>
  assert.throws(() =>
    decide(
      A(7),
      { version: 7, action: "revise", test: "L3", answer: "yes", reason: "  " },
      "examiner",
    ),
  ));
check("conflict no weight", () => view(A(7)).finding.confidence === null);
check(
  "conflict stops policy",
  () => !engine(A(7).source).recommend(A(7)).choices.length,
);
check(
  "appeal restores one",
  () =>
    view(A(8)).finding.total === 1 &&
    A(8).readings[2].revision === 2 &&
    A(8).budget === A(7).budget,
);
test("published immutable", () =>
  assert.throws(() => decide(F(7), { action: "open", version: 7 }, "curator")));
test("reject duplicate strip", () =>
  assert.throws(() =>
    validate({
      ...flood,
      fragments: flood.fragments.map(() => flood.fragments[0]),
    }),
  ));
test("reject bad cost", () =>
  assert.throws(() =>
    validate({ ...ash, tests: [{ ...ash.tests[0], cost: 0 }] }),
  ));
check("Brier evaluation matches runtime", () => {
  const t = require("../data/archive.json").filter((x) => x.batch > 90);
  return (
    Math.abs(
      t.reduce((n, x) => n + (probability(x) - x.joined) ** 2, 0) / t.length -
        model.brier,
    ) < 1e-12
  );
});
check("constant weight and score ties", () => {
  const f = engine({ collection: flood, model }).analyse([], true);
  return (
    f.confidence === 0.5 &&
    f.candidates.every((x, i, a) => !i || x.key > a[i - 1].key)
  );
});
for (const s of [A(7), A(8), F(5)])
  test("minimum subsets " + s.source.collection.name + s.version, () => {
    const x = o.proof(s.source.collection, s.readings),
      f = view(s).finding;
    assert.deepEqual(f.proof.ids, x.basis);
    assert.deepEqual(f.withdrawal?.ids ?? null, x.withdrawal);
  });
for (const c of [flood, ash])
  test("all actions match independent exhaustive tree " + c.name, () => {
    const expected = o.tree(c).choices,
      got = engine({ collection: c, model }).recommend(
        opening({ collection: c, model }),
      ).choices;
    assert.equal(expected.length, got.length);
    expected.forEach((x, i) => {
      assert.equal(got[i].id, x.id);
      for (const k of ["worst", "mean", "cost"])
        assert.ok(Math.abs(got[i][k] - x[k]) <= 1e-9);
    });
  });
let seed = 241826;
const rand = () => (seed = (seed * 16807) % 2147483647) % 2;
for (let i = 0; i < 6; i++) {
  const c = structuredClone(ash);
  c.allowance = rand();
  c.fragments[4].turn = !!rand();
  c.cards.push({
    kind: "before",
    box: "Mist",
    yes: !!rand(),
    a: rand() ? "Q" : "D",
    b: "N",
  });
  test("synthetic seed 241826 variant " + i, () => {
    const w = o.enumerate(c),
      e = engine({ collection: c, model });
    assert.equal(e.analyse([]).total, w.length);
    for (const x of w) assert.equal(e.inspect(x.key, []).denied, x.d);
  });
}
