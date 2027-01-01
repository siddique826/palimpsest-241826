import { readFileSync } from "node:fs";
type Strip = {
  id: string;
  words: string;
  slots: number[];
  marks: string;
  ink: number;
  fibres: number;
  level: number;
  turn: boolean;
};
type Fact = { kind: string; a: string; b: string };
type Probe = Fact & { id: string; cost: number; patches: string[] };
export type Collection = {
  name: string;
  length: number;
  budget: number;
  allowance: number;
  fragments: Strip[];
  cards: (Fact & { box: string; yes: boolean })[];
  tests: Probe[];
};
export type Reading = { test: string; answer: string; revision: number };
export type Position = {
  pending?: string;
  budget: number;
  readings: Reading[];
};
const load = (name: string) => {
  if (!/^[a-zA-Z0-9_-]+$/.test(name))
    throw Error("Invalid collection filename");
  return JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
};
export const collection: Collection = load(process.env.COLLECTION || "flood");
export const model = load("model");
import { createHash } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
export const digest = (x: unknown) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
export const ascii = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export type Source = { collection: Collection; model: typeof model };
export const source = { collection, model };
export function validate(c: Collection) {
  const range = (x: number, m: number) =>
    Number.isInteger(x) && x >= 0 && x <= m;
  const text = (x: string) => typeof x === "string" && !!x.trim();
  const uniq = (a: any[]) => new Set(a).size === a.length;
  const ids = (a: { id: string }[]) =>
    uniq(a.map((f) => f.id)) &&
    a.every(
      (f) => /^[A-Za-z0-9_]{1,40}$/.test(f.id) && typeof f.id === "string",
    );
  if (
    !c ||
    !text(c.name) ||
    !range(c.length, 7) ||
    c.length < 4 ||
    !range(c.budget, 6) ||
    !range(c.allowance, 12) ||
    ![c.fragments, c.cards, c.tests].every(Array.isArray) ||
    c.fragments.length !== 2 * c.length ||
    c.cards.length > 12 ||
    c.tests.length > 10 ||
    !ids(c.fragments) ||
    !ids(c.tests)
  )
    throw Error("Invalid collection size, ids or budget");
  const has = (x: string) => c.fragments.some((f) => f.id === x);
  const valid = (r: Fact) =>
    has(r.a) &&
    (["upper", "turned"].includes(r.kind) ||
      (["same", "before"].includes(r.kind) && has(r.b)));
  if (
    !["A", "B", "Q", "W", "N"].every(has) ||
    !c.fragments.every(
      (f) =>
        text(f.words) &&
        text(f.marks) &&
        f.marks.length === 2 &&
        typeof f.turn === "boolean" &&
        Array.isArray(f.slots) &&
        f.slots.length &&
        uniq(f.slots) &&
        f.slots.every((x) => range(x, c.length - 1)) &&
        [f.ink, f.fibres, f.level].every(
          (x, i) => Number.isFinite(x) && x >= 0 && x <= [100, 100, 25][i],
        ),
    )
  )
    throw Error("Invalid fragment");
  if (
    !c.cards.every(
      (r) => text(r.box) && typeof r.yes === "boolean" && valid(r),
    ) ||
    !c.tests.every(
      (t) =>
        valid(t) &&
        t.id !== "STOP" &&
        Number.isSafeInteger(t.cost) &&
        t.cost > 0 &&
        Array.isArray(t.patches) &&
        t.patches.length &&
        uniq(t.patches) &&
        t.patches.every(text),
    )
  )
    throw Error("Invalid card or inspection");
}
type Tile = Strip & { reverse: boolean; left: string; right: string };
type Rows = Tile[][];
export function holds(rows: Rows, r: Fact) {
  const row = rows[0].some((x) => x.id === r.a) ? 0 : 1,
    line = rows[row],
    i = line.findIndex((x) => x.id === r.a),
    j = line.findIndex((x) => x.id === r.b);
  return r.kind === "upper"
    ? row === 0
    : r.kind === "turned"
      ? line[i].reverse
      : r.kind === "same"
        ? j >= 0
        : i < j;
}
export const join = (a: string, b: string) =>
  !["^", "$"].includes(a) &&
  !["^", "$"].includes(b) &&
  (a === b || a === "?" || b === "?");
export function probability(
  s: { ink: number; fibres: number; gap: number },
  m = model,
) {
  const z = [1, s.ink / 100, s.fibres / 100, s.gap / 25].reduce(
    (v, x, i) => v + x * m.w[i],
    0,
  );
  return Math.max(1e-9, Math.min(1 - 1e-9, 1 / (1 + Math.exp(-z))));
}
function subsets<T>(items: T[], pass: (x: T[]) => boolean) {
  const tried: number[] = [];
  for (let n = 0; n <= items.length; n++) {
    tried[n] = 0;
    function walk(i: number, a: T[]): T[] | null {
      if (a.length === n) {
        tried[n]++;
        return pass(a) ? a : null;
      }
      for (let j = i; j <= items.length - n + a.length; j++) {
        const hit = walk(j + 1, [...a, items[j]]);
        if (hit) return hit;
      }
      return null;
    }
    const hit = walk(0, []);
    if (hit) return { hit, tried };
  }
  return { hit: null, tried };
}
function build(src: Source) {
  const { collection: c, model: m } = src;
  validate(c);
  const rows: Rows = [[], []],
    used = new Set<string>(),
    l = c.length;
  const options = c.fragments.flatMap((s) =>
    (s.turn ? [false, true] : [false]).map((reverse) => ({
      ...s,
      reverse,
      left: s.marks[+reverse],
      right: s.marks[+!reverse],
    })),
  );
  const slots = Array.from({ length: l * 2 }, (_, i) =>
    options.filter(
      (t) =>
        t.slots.includes(i % l) &&
        (i % l
          ? t.id !== "A" && t.id !== "B" && !["^", "$"].includes(t.left)
          : t.left === "^" && t.id === (i ? "B" : "A")) &&
        (i % l === l - 1 ? t.right === "$" : !["^", "$"].includes(t.right)),
    ),
  );
  function describe(rows: Rows) {
    const cards = c.cards.filter((r) => holds(rows, r) !== r.yes);
    const rejected = [...new Set(cards.map((x) => x.box))];
    const seams = rows.flatMap((row) =>
      row.slice(1).map((b, i) => {
        const a = row[i],
          x = {
            ink: 100 - Math.abs(a.ink - b.ink),
            fibres: 100 - Math.abs(a.fibres - b.fibres),
            gap: Math.abs(a.level - b.level),
          };
        return { from: a.id, to: b.id, ...x, p: probability(x, m) };
      }),
    );
    const names = rows.map((row) =>
      row.map((t) => t.id + (t.reverse ? "-" : "+")),
    );
    return {
      key: names.map((v) => v.join(".")).join("/"),
      names,
      denied: holds(rows, { kind: "same", a: "Q", b: "N" }),
      rejected,
      boxes: rejected.map((box) => ({
        box,
        cards: cards.filter((x) => x.box === box),
      })),
      score: seams.reduce((v, e) => v + Math.log(e.p), 0),
      seams,
      lines: rows.map((row) => row.map((t) => t.words).join(" ")),
      answers: Object.fromEntries(
        c.tests.map((t) => [t.id, holds(rows, t) ? "yes" : "no"]),
      ),
    };
  }
  type World = ReturnType<typeof describe>;
  const worlds: World[] = [];
  function visit(i: number) {
    if (i === 2 * l) {
      worlds.push(describe(rows));
      return;
    }
    const line = rows[Math.floor(i / l)];
    for (const tile of slots[i]) {
      if (
        used.has(tile.id) ||
        (line.length && !join(line.at(-1)!.right, tile.left))
      )
        continue;
      used.add(tile.id);
      line.push(tile);
      const bad = new Set<string>();
      for (const r of c.cards)
        if (
          used.has(r.a) &&
          (!["same", "before"].includes(r.kind) || used.has(r.b)) &&
          holds(rows, r) !== r.yes
        )
          bad.add(r.box);
      if (bad.size <= c.allowance) visit(i + 1);
      line.pop();
      used.delete(tile.id);
    }
  }
  visit(0);
  worlds.sort((a, b) => b.score - a.score || ascii(a.key, b.key));
  const pool = (rs: Reading[]) =>
    worlds.filter((w) =>
      rs.every((r) => r.answer === "blank" || w.answers[r.test] === r.answer),
    );
  const inspect = (key: string, rs: Reading[]) =>
    pool(rs).find((w) => w.key === key) ?? null;
  function explain(key: string, rs: Reading[]) {
    const split = key.split("/").map((s) => s.split("."));
    if (split.length !== 2 || split.some((a) => a.length !== l))
      return "Use two rows of " + l + " positions";
    const seen = new Set<string>(),
      candidate: Rows = [[], []];
    for (const [i, name] of split.flat().entries()) {
      const t = slots[i].find((t) => t.id + (t.reverse ? "-" : "+") === name);
      if (!t)
        return name + " violates slot, orientation or exterior at " + (i % l);
      if (seen.has(t.id)) return "Duplicate " + t.id;
      const line = candidate[Math.floor(i / l)];
      if (line.length && !join(line.at(-1)!.right, t.left))
        return "Incompatible seam before " + name;
      line.push(t);
      seen.add(t.id);
    }
    const w = describe(candidate);
    if (w.rejected.length > c.allowance)
      return "Too many disputed boxes: " + w.rejected.join(", ");
    return (
      "Contradicts " +
      rs
        .filter((r) => r.answer !== "blank" && w.answers[r.test] !== r.answer)
        .map((r) => r.test)
        .join(", ")
    );
  }
  const classify = (a: World[]) =>
    !a.length
      ? "Conflict"
      : a.every((w) => w.denied)
        ? "Denied"
        : a.every((w) => !w.denied)
          ? "Affirmed"
          : "Disputed";
  function analyse(rs: Reading[], constant = false) {
    const a = pool(rs);
    if (constant) a.sort((x, y) => ascii(x.key, y.key));
    const verdict = classify(a),
      negative = a.filter((w) => w.denied).length,
      positive = a.length - negative;
    const weights = a.map((w) =>
        constant ? 1 : Math.exp(w.score - a[0].score),
      ),
      mass = weights.reduce((a, b) => a + b, 0);
    const active = rs
      .filter((r) => r.answer !== "blank")
      .sort((x, y) => ascii(x.test, y.test));
    const seek = (fn: (x: Reading[]) => boolean) => {
      const { hit, tried } = subsets(active, fn);
      return { ids: hit?.map((x) => x.test) ?? null, tried };
    };
    const proof =
      verdict === "Disputed"
        ? null
        : seek((x) => classify(pool(x)) === verdict);
    const withdrawal =
      verdict === "Conflict"
        ? seek((x) => pool(active.filter((r) => !x.includes(r))).length > 0)
        : null;
    const score = (w: World) =>
      constant ? 2 * (l - 1) * Math.log(m.base) : w.score;
    const denial = a.find((w) => w.denied),
      affirmation = a.find((w) => !w.denied);
    const delta = new Map<string, number>();
    for (const w of [denial, affirmation])
      if (w)
        for (const e of w.seams) {
          const k = e.from + "→" + e.to;
          delta.set(
            k,
            (delta.get(k) || 0) +
              (w.denied ? 1 : -1) * Math.log(constant ? m.base : e.p),
          );
        }
    const differences = [...delta]
      .filter((x) => x[1])
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const evidence = proof
      ? proof.ids
          ?.map((id) => id + "=" + active.find((x) => x.test === id)?.answer)
          .join(", ") || "the opening catalogue"
      : "opposing readings " + denial?.key + " and " + affirmation?.key;
    const label =
      "The Flood archive of Avar • " +
      verdict +
      ". " +
      (verdict === "Conflict"
        ? "No reconstruction fits "
        : verdict === "Disputed"
          ? "Both accounts remain possible under "
          : verdict === "Denied"
            ? "The queen’s sentence denies the order under "
            : "The queen’s sentence affirms the order under ") +
      evidence +
      ". This concerns the language of the depositions. The queen’s actual conduct remains a separate question.";
    return {
      verdict,
      total: a.length,
      negative,
      positive,
      pairs: negative * positive,
      transcriptions: new Set(a.map((w) => JSON.stringify(w.lines))).size,
      confidence: mass
        ? weights.reduce((s, v, i) => s + (a[i].denied ? v : 0), 0) / mass
        : null,
      candidates: a.slice(0, 12).map((w) => ({
        key: w.key,
        score: score(w),
        denied: w.denied,
        lines: w.lines,
      })),
      contrast: a.find((w) => w.denied !== a[0].denied)?.key,
      proof,
      withdrawal,
      denial: denial?.key,
      affirmation: affirmation?.key,
      differences,
      label: label.replace(
        "The Flood archive of Avar",
        "Royal Archive of Avar",
      ),
    };
  }
  const consumed = (s: Position) =>
    c.tests
      .filter(
        (t) => s.pending === t.id || s.readings.some((r) => r.test === t.id),
      )
      .flatMap((t) => t.patches);
  function remaining(s: Position) {
    const used = consumed(s);
    return c.tests.filter(
      (t) => t.cost <= s.budget && !t.patches.some((p) => used.includes(p)),
    );
  }
  function recommend(s: Position) {
    const start = performance.now();
    if (s.pending || !pool(s.readings).length)
      return {
        choices: [],
        states: 0,
        reason: s.pending ? "Awaiting transcript" : "Conflict",
      };
    const memo = new Map<string, any[]>();
    const compare = (x: any, y: any) =>
      x.worst - y.worst ||
      (Math.abs(x.mean - y.mean) > 1e-9
        ? x.mean - y.mean
        : Math.abs(x.cost - y.cost) > 1e-9
          ? x.cost - y.cost
          : x.id === y.id
            ? 0
            : x.id === "STOP"
              ? -1
              : y.id === "STOP"
                ? 1
                : ascii(x.id, y.id));
    function solve(
      a: World[],
      tests: Probe[],
      budget: number,
      blank: boolean,
      mask: string[],
      depth: number,
    ): any[] {
      const k = JSON.stringify([
        mask.slice().sort(),
        budget,
        blank,
        tests.map((t) => t.id),
      ]);
      const found = memo.get(k);
      if (found) return found;
      const d = a.filter((w) => w.denied).length,
        pairs = d * (a.length - d);
      const choices: any[] = [
        { id: "STOP", worst: pairs, mean: pairs, cost: 0, branches: [] },
      ];
      if (pairs)
        for (const t of tests) {
          if (t.cost > budget) continue;
          const rest = tests.filter(
            (v) => !v.patches.some((p) => t.patches.includes(p)),
          );
          const branches: any[] = [];
          let mean = 0,
            cost = t.cost,
            worst = 0;
          for (const answer of blank ? ["yes", "no", "blank"] : ["yes", "no"]) {
            const next =
              answer === "blank"
                ? a
                : a.filter((w) => w.answers[t.id] === answer);
            if (!next.length) continue;
            const p =
              answer === "blank"
                ? 0.2
                : ((blank ? 0.8 : 1) * next.length) / a.length;
            const child = solve(
              next,
              rest,
              budget - t.cost,
              blank && answer !== "blank",
              [...mask, t.id + ":" + answer],
              depth + 1,
            );
            const b = child[0];
            mean += p * b.mean;
            cost += p * b.cost;
            worst = Math.max(worst, b.worst);
            if (depth < 2)
              branches.push({
                answer,
                size: next.length,
                p,
                credits: budget - t.cost,
                pairs: b.worst,
                next: b.id,
                choices: depth === 0 ? child : undefined,
              });
          }
          choices.push({ id: t.id, worst, mean, cost, branches });
        }
      choices.sort(compare);
      memo.set(k, choices);
      return choices;
    }
    const choices = solve(
      pool(s.readings),
      remaining(s),
      s.budget,
      !s.readings.some((r) => r.answer === "blank"),
      [],
      0,
    );
    return { choices, states: memo.size, ms: performance.now() - start };
  }
  return {
    analyse,
    inspect,
    explain,
    remaining,
    consumed,
    recommend,
    collection: c,
    model: m,
    revision: digest(c),
    modelRevision: digest(m),
  };
}
const archives = new Map<string, ReturnType<typeof build>>();
export function engine(src: Source = source, allowance?: number) {
  if (allowance !== undefined) {
    if (!Number.isInteger(allowance) || allowance < 0 || allowance > 12)
      throw new BadRequestException("Invalid allowance");
    src = { ...src, collection: { ...src.collection, allowance } };
  }
  const key = digest(src);
  if (!archives.has(key)) {
    if (archives.size >= 12) archives.delete(archives.keys().next().value!);
    archives.set(key, build(src));
  }
  return archives.get(key)!;
}
export const { analyse, remaining, recommend, inspect } = engine();
