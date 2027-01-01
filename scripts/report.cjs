const { engine } = require("../dist/evidence"),
  oracle = require("./oracle.cjs"),
  assert = require("node:assert/strict");
for (const name of ["flood", "appeal"]) {
  const events = require("../evidence/" + name + ".json"),
    src = events[0].snapshot.source,
    c = src.collection,
    e = engine(src),
    optimal = oracle.tree(c),
    cheapest = oracle.tree(c, true);
  const stages = events
    .filter((x) => [1, 3, 5, 7, 8, events.length].includes(x.version))
    .map((x) => {
      const s = x.snapshot,
        rs = s.readings,
        f = e.analyse(rs),
        z = oracle.proof(c, rs),
        plan = e.recommend(s);
      assert.deepEqual(
        [
          f.negative,
          f.positive,
          f.verdict,
          f.proof?.ids ?? null,
          f.withdrawal?.ids ?? null,
        ],
        [z.denials, z.affirmations, z.verdict, z.basis, z.withdrawal],
      );
      if (s.version === 1)
        for (const [i, v] of plan.choices.entries()) {
          const other = optimal.choices[i];
          assert.equal(other.id, v.id);
          for (const k of ["worst", "mean", "cost"])
            assert.ok(Math.abs(other[k] - v[k]) < 1e-9);
        }
      return {
        version: x.version,
        verifier: z,
        budget: s.budget,
        unused: x.response.unused,
        policy: {
          ms: plan.ms,
          states: plan.states,
          choices: plan.choices.map(({ branches, ...t }) => t),
        },
        constant: e.analyse(rs, true).candidates.slice(0, 5),
        blankAlternatives: rs.map((r) => {
          const a = e.analyse(rs.filter((q) => q !== r));
          return {
            blank: r.test,
            verdict: a.verdict,
            total: a.total,
            negative: a.negative,
          };
        }),
      };
    });
  console.log(
    name,
    stages.map((x) => [x.version, x.verifier.verdict, x.verifier.total]),
    cheapest.choices[0],
  );
  require("fs").writeFileSync(
    "evidence/" + name + "-audit.json",
    JSON.stringify({ optimal, cheapest, stages }, null, 2),
  );
}
