const rows = require("../data/archive.json");
const { probability } = require("../dist/evidence");
const train = rows.filter((r) => r.batch <= 90),
  test = rows.filter((r) => r.batch > 90);
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const constant = mean(train.map((s) => s.joined));
function summary(predict) {
  const bins = Array.from({ length: 5 }, () => []);
  const obs = test.map((row) => {
    const p = predict(row);
    bins[Math.min(4, Math.floor(p * 5))].push({ p, y: row.joined });
    return (p - row.joined) ** 2;
  });
  return {
    n: obs.length,
    brier: mean(obs),
    bands: bins.map((b, i) => ({
      lower: i / 5,
      n: b.length,
      predicted: mean(b.map((s) => s.p)),
      observed: mean(b.map((s) => s.y)),
    })),
  };
}
const grid = require("../data/evaluation.json").grid;
function lookup(s) {
  const key = [s.ink, s.fibres, s.gap]
    .map((x, i) => Math.min(3, Math.floor((x * 4) / (i === 2 ? 25 : 100))))
    .join("/");
  const [k, n] = grid[key] || [0, 0];
  return (k + 4 * constant) / (n + 4);
}
console.log(
  JSON.stringify(
    {
      constant: summary(() => constant),
      logit: summary(probability),
      grid: summary(lookup),
    },
    null,
    2,
  ),
);
