const rows = require("../data/archive.json"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
if (
  rows.length !== 2160 ||
  rows.some(
    (r) =>
      !Number.isInteger(r.batch) ||
      r.batch < 1 ||
      r.batch > 120 ||
      ![0, 1].includes(r.joined) ||
      ![r.ink, r.fibres, r.gap].every(
        (v, i) => Number.isFinite(v) && v >= 0 && v <= [100, 100, 25][i],
      ),
  )
)
  throw Error("Invalid archive");
const vec = (r) => [1, r.ink / 100, r.fibres / 100, r.gap / 25];
function fit(set) {
  const w = [0, 0, 0, 0],
    base = mean(set.map((x) => x.joined));
  const predict = (s) =>
    1 / (1 + Math.exp(-vec(s).reduce((a, b, i) => a + b * w[i], 0)));
  for (let epoch = 0; epoch < 160; epoch++)
    for (const s of set) {
      const d = s.joined - predict(s);
      vec(s).forEach((x, i) => (w[i] += 0.025 * d * x));
    }
  const cell = (s) =>
    [s.ink, s.fibres, s.gap]
      .map((x, i) => Math.min(3, Math.floor((x * 4) / (i === 2 ? 25 : 100))))
      .join("/");
  const bins = {};
  for (const s of set) {
    const b = (bins[cell(s)] ??= [0, 0]);
    b[0] += s.joined;
    b[1]++;
  }
  return {
    w,
    base,
    bins,
    methods: {
      constant: () => base,
      logit: predict,
      grid: (s) => {
        const [k, n] = bins[cell(s)] || [0, 0];
        return (k + 4 * base) / (n + 4);
      },
    },
  };
}
function compare(f, test) {
  return Object.fromEntries(
    Object.entries(f.methods).map(([name, fn]) => {
      const bands = Array.from({ length: 5 }, () => []);
      const brier = mean(
        test.map((s) => {
          const p = fn(s);
          bands[Math.min(4, Math.floor(p * 5))].push([p, s.joined]);
          return (p - s.joined) ** 2;
        }),
      );
      return [
        name,
        {
          n: test.length,
          brier,
          bands: bands.map((b, i) => ({
            lower: i / 5,
            n: b.length,
            predicted: b.length ? mean(b.map((x) => x[0])) : null,
            observed: b.length ? mean(b.map((x) => x[1])) : null,
          })),
        },
      ];
    }),
  );
}
const dev = compare(
  fit(rows.filter((r) => r.batch <= 75)),
  rows.filter((r) => r.batch > 75 && r.batch <= 90),
);
const chosen = Object.keys(dev).sort((a, b) => dev[a].brier - dev[b].brier)[0];
if (chosen !== "logit")
  throw Error("Revisit operational model on development data");
const train = rows.filter((r) => r.batch <= 90),
  f = fit(train),
  test = compare(
    f,
    rows.filter((r) => r.batch > 90),
  );
const record = {
  version: "logit-2",
  w: f.w,
  base: f.base,
  trainingRows: train.length,
  features: ["bias", "ink/100", "fibres/100", "gap/25"],
  seed: 9377,
  order: "archive order, 160 passes, SGD 0.025",
  fit: "1..75 develop 76..90 refit 1..90 evaluate 91..120",
  command: "npm run train",
  archiveSha256: crypto
    .createHash("sha256")
    .update(fs.readFileSync("data/archive.json"))
    .digest("hex"),
  brier: test.logit.brier,
};
fs.writeFileSync("data/model.json", JSON.stringify(record, null, 2));
fs.writeFileSync(
  "data/evaluation.json",
  JSON.stringify({ dev, chosen, test, grid: f.bins }, null, 2),
);
console.log(record);
