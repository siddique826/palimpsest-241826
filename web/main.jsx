import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Routes,
  Route,
  NavLink,
  useSearchParams,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Provider, useSelector, useDispatch } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
const Folio = createContext(null),
  useDesk = () => useContext(Folio);
const pins = createSlice({
  name: "pin",
  initialState: "",
  reducers: { set: (_, a) => a.payload },
});
const store = configureStore({ reducer: pins.reducer });
const pct = (x) => (x == null ? "—" : (100 * x).toFixed(2) + "%");
const fact = (r) =>
  r.kind === "upper"
    ? r.a + " in Dawn"
    : r.kind === "turned"
      ? r.a + " reversed"
      : r.a + (r.kind === "same" ? " with " : " before ") + r.b;
async function api(path, body) {
  const r = await fetch("/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(9000),
  });
  if (r.status === 401 && path !== "login")
    window.dispatchEvent(new Event("expired"));
  const x = await r.json();
  if (!r.ok)
    throw Object.assign(Error([x.message || r.statusText].flat().join(" ")), {
      status: r.status,
    });
  return x;
}
function Seal() {
  return (
    <svg
      aria-hidden="true"
      width="40"
      height="40"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <circle cx="24" cy="24" r="22" />
      <path d="M9 27h30M13 23a11 11 0 0 1 22 0zM12 31h24M16 35h16M20 39h8M24 6v4M9 13l4 3M39 13l-4 3" />
    </svg>
  );
}
function Login({ enter, expired }) {
  const [role, set] = useState("curator"),
    [pw, write] = useState(""),
    [error, report] = useState(
      expired ? "Session expired. Sign in to resume." : "",
    );
  return (
    <main className="login">
      <section>
        <Seal />
        <small>Royal Archive of Avar</small>
        <h1>Palimpsest</h1>
        <p>
          Two depositions. One surviving “not”.
          <br />
          Which witness denied the order?
        </p>
        <div className="art" aria-hidden="true">
          <div /> <i /> <b />{" "}
        </div>
      </section>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const x = await api("login", { name: role, password: pw });
            sessionStorage.token = x.token;
            sessionStorage.role = x.role;
            enter(x.role);
          } catch (err) {
            report(
              err.status === 401
                ? "Check the selected role and password."
                : err.message,
            );
          }
        }}
      >
        <small>Restricted collection</small>
        <h2>Enter the archive</h2>
        <label>
          Console
          <select value={role} onChange={(e) => set(e.target.value)}>
            {["curator", "examiner", "historian"].map((x) => (
              <option value={x} key={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={pw}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <button className="primary w-100">Sign in</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
function Finding({ f }) {
  return (
    <div className="stats">
      {[
        ["Finding", f.verdict],
        ["Physical", f.total],
        ["Text pairs", f.transcriptions],
        ["Deny / affirm", f.negative + " / " + f.positive],
        ["Opposing pairs", f.pairs],
        ["Denial weight", pct(f.confidence)],
      ].map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
function Proof({ f }) {
  return (
    <section className="paper">
      <small>
        {f.verdict === "Disputed" ? "Opposing accounts" : "Minimum evidence"}
      </small>
      <h3>{f.verdict}</h3>
      <p>{f.label}</p>
      {[
        ["Basis", f.proof],
        ["Withdraw to restore", f.withdrawal],
      ].map(
        ([name, v]) =>
          v && (
            <p key={name}>
              <b>{name}</b> ·{" "}
              {v.ids === null
                ? "Opening conflict cannot be repaired"
                : v.ids.join(", ") || "Opening rules alone"}
              <br />
              Subsets checked{" "}
              {v.tried.map((n, i) => "size " + i + " × " + n).join(" · ")}
            </p>
          ),
      )}
      {f.withdrawal && (
        <p>
          One set establishes inconsistency. The other removes enough evidence
          to admit a witness. Resources stay spent.
        </p>
      )}
      {f.verdict === "Disputed" && (
        <details>
          <summary>Seam differences · denial minus affirmation</summary>
          {f.differences.map(([k, n]) => (
            <div key={k}>
              {k} · {n.toFixed(5)}
            </div>
          ))}
          <p>
            Log contributions share strips. Relative weights cannot establish a
            fact.
          </p>
        </details>
      )}
    </section>
  );
}
function Witness({ code, against, focus }) {
  const { url, run, c } = useDesk(),
    [w, show] = useState(null);
  useEffect(() => {
    let alive = true;
    show(null);
    if (code)
      run(async () => {
        const data = await api(url("/check"), { key: code });
        if (alive) show(data);
      });
    return () => {
      alive = false;
    };
  }, [code, url("/check")]);
  if (!w) return null;
  const other = against && against.split("/").map((x) => x.split("."));
  return (
    <section className="paper">
      <div className="line">
        <small>{w.denied ? "Denial" : "Affirmation"}</small>
        <span>log score {w.score.toFixed(5)}</span>
      </div>
      {w.names.map((line, r) => (
        <div key={r}>
          <h3>{r ? "Dusk" : "Dawn"}</h3>
          <p>{w.lines[r]}</p>
          <div className="strips">
            {line.map((v, i) => {
              const t = c.fragments.find((t) => t.id === v.slice(0, -1)),
                diff = other && other[r][i] !== v;
              return (
                <button
                  key={v}
                  className={diff ? "diff" : ""}
                  onClick={() => focus(t.id)}
                >
                  <b>
                    {v} {diff ? "Δ" : ""}
                  </b>
                  {t.words}
                  <code>
                    {v.endsWith("-")
                      ? [...t.marks].reverse().join("")
                      : t.marks}
                  </code>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <details>
        <summary>
          Seams, disputed boxes ({w.rejected.length}) and answers
        </summary>
        {w.boxes.map((b) => (
          <p key={b.box}>
            {b.box} ·{" "}
            {b.cards
              .map((t) => fact(t) + " recorded " + (t.yes ? "yes" : "no"))
              .join(", ")}
          </p>
        ))}
        <p>
          {Object.entries(w.answers)
            .map(([k, v]) => k + " " + v)
            .join(" · ")}
        </p>
        <table>
          <thead>
            <tr>
              {["Seam", "Ink", "Fibres", "Gap", "Fit"].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {w.seams.map((e) => (
              <tr key={e.from}>
                <td>
                  {e.from} → {e.to}
                </td>
                <td>{e.ink}</td>
                <td>{e.fibres}</td>
                <td>{e.gap}</td>
                <td>{pct(e.p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
function Table() {
  const { s, c, url, run } = useDesk(),
    f = s.finding;
  const pinned = useSelector((s) => s),
    dispatch = useDispatch();
  const choices = useMemo(
    () => [
      ...new Set(
        [...f.candidates.map((x) => x.key), f.contrast].filter(Boolean),
      ),
    ],
    [f],
  );
  const [code, set] = useState(choices[0] || ""),
    [id, focus] = useState("Q"),
    [draft, edit] = useState(choices[0] || ""),
    [result, report] = useState(""),
    [index, pick] = useState(0);
  const t = c.fragments.find((x) => x.id === id),
    tokens = draft.split(/[./]/);
  const change = (arr) => {
    edit(
      arr.slice(0, c.length).join(".") + "/" + arr.slice(c.length).join("."),
    );
    report("");
  };
  const choose = (x) => {
    set(x);
    edit(x);
    report("");
  };
  return (
    <div className="columns">
      <div>
        <div className="line">
          <h2>Reading table</h2>
          {f.contrast && (
            <button
              onClick={() => {
                dispatch(pins.actions.set(f.affirmation));
                choose(f.denial);
              }}
            >
              Compare opposites
            </button>
          )}
        </div>
        {choices.length > 0 && (
          <>
            <label>
              Ranked physical readings
              <select value={code} onChange={(e) => choose(e.target.value)}>
                {[...new Set([...choices, code])].map((x, i) => (
                  <option key={x} value={x}>
                    {f.candidates[i]
                      ? "#" + (i + 1) + " · " + f.candidates[i].score.toFixed(4)
                      : "Witness"}{" "}
                    · {x}
                  </option>
                ))}
              </select>
            </label>
            <Witness code={code} against={pinned} focus={focus} />
            <button
              onClick={() => dispatch(pins.actions.set(pinned ? "" : code))}
            >
              {pinned ? "Clear pin" : "Pin reading"}
            </button>
            {pinned && (
              <>
                <h3>Pinned witness · Δ changed position</h3>
                <Witness code={pinned} against={code} focus={focus} />
              </>
            )}
          </>
        )}
        <section>
          <h3>Manual reconstruction</h3>
          <label>
            Physical key
            <input
              value={draft}
              onChange={(e) => {
                edit(e.target.value);
                report("");
              }}
            />
          </label>
          {tokens.length === 2 * c.length && (
            <div className="line">
              <label>
                Position
                <select
                  value={index}
                  onChange={(e) => pick(Number(e.target.value))}
                >
                  {tokens.map((x, i) => (
                    <option key={i} value={i}>
                      {i < c.length ? "Dawn" : "Dusk"} {i % c.length} · {x}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Exchange with
                <select
                  value=""
                  onChange={(e) => {
                    let j = Number(e.target.value),
                      a = [...tokens];
                    [a[index], a[j]] = [a[j], a[index]];
                    change(a);
                  }}
                >
                  <option disabled value="">
                    Move strip
                  </option>
                  {tokens.map((x, i) => (
                    <option key={i} value={i}>
                      {x}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={
                  !c.fragments.find((t) => t.id === tokens[index]?.slice(0, -1))
                    ?.turn
                }
                onClick={() => {
                  const a = [...tokens];
                  a[index] =
                    a[index].slice(0, -1) +
                    (a[index].endsWith("+") ? "-" : "+");
                  change(a);
                }}
              >
                Reverse
              </button>
            </div>
          )}
          <button
            className="primary"
            disabled={!draft}
            onClick={() =>
              run(async () => {
                report("");
                const w = await api(url("/check"), { key: draft });
                set(w.key);
                report("Admitted");
              })
            }
          >
            Check order
          </button>{" "}
          <span role="status">{result}</span>
        </section>
      </div>
      <aside>
        <h2>Fragment tray</h2>
        <section>
          <div className="tray">
            {c.fragments.map((v) => (
              <button
                key={v.id}
                aria-pressed={v === t}
                onClick={() => focus(v.id)}
              >
                <b>{v.id}</b> {v.words}
              </button>
            ))}
          </div>
          <h3>
            {id} · {t.words}
          </h3>
          <p>
            Edges {t.marks} · slots {t.slots.join(", ")} ·{" "}
            {t.turn ? "reversible" : "fixed"}
            <br />
            Ink {t.ink} · fibres {t.fibres} · level {t.level}
          </p>
          {[...c.cards, ...c.tests]
            .filter((x) => x.a === id || x.b === id)
            .map((x, i) => (
              <div key={i}>
                {x.box || x.id} · {fact(x)} ·{" "}
                {x.box
                  ? x.yes
                    ? "yes"
                    : "no"
                  : s.readings.find((r) => r.test === x.id)?.answer || "unread"}
              </div>
            ))}
        </section>
        <Proof f={f} />
      </aside>
    </div>
  );
}
function Correction({ readings, send }) {
  const [test, set] = useState(readings[0].test),
    [reason, write] = useState("");
  const r = readings.find((t) => t.test === test),
    answer = r.answer === "yes" ? "no" : "yes";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send({ action: "revise", test, answer, reason });
      }}
    >
      <h3>Correct a transcript</h3>
      <label>
        Inspection
        <select value={test} onChange={(e) => set(e.target.value)}>
          {readings.map((x) => (
            <option key={x.test}>{x.test}</option>
          ))}
        </select>
      </label>
      <label>
        Reason
        <input
          required
          maxLength={400}
          value={reason}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <button disabled={!reason.trim()}>
        Revise {r.answer} to {answer}
      </button>
    </form>
  );
}
function Branches({ items }) {
  return items.map((t) => (
    <details key={t.id}>
      <summary>
        {t.id} · {t.worst} worst · {t.mean.toFixed(3)} mean ·{" "}
        {t.cost.toFixed(3)} cost
      </summary>
      {t.branches.map((b) => (
        <div className="branch" key={b.answer}>
          <b>
            {b.answer} · {pct(b.p)}
          </b>{" "}
          · {b.size} layouts · {b.credits} credits · next {b.next}
          {b.choices && <Branches items={b.choices} />}
        </div>
      ))}
    </details>
  ));
}
function Lab() {
  const { s, c, url, run, send, role, locked } = useDesk(),
    [plan, set] = useState(null);
  const active = s.readings.filter((r) => r.answer !== "blank"),
    blank = active.length !== s.readings.length;
  useEffect(() => {
    run(async () => set(await api(url("/plan"))));
  }, [s.version]);
  return (
    <div className="columns">
      <div>
        <h2>Conservation desk</h2>
        <section>
          <p>
            <b>{s.budget} credits</b> · blank {blank ? "used" : "available"}
            <br />
            Free patches · {s.unused.join(", ") || "none"}
            <br />
            Spent · {s.consumed.join(", ") || "none"}
          </p>
          {s.pending && <h3>Pending · {s.pending}</h3>}
          {!locked && (
            <>
              {role === "curator" && s.phase === "Sealed" && (
                <button
                  className="primary"
                  onClick={() => send({ action: "open" })}
                >
                  Open collection
                </button>
              )}
              {role === "curator" && s.phase === "Study" && (
                <button onClick={() => send({ action: "submit" })}>
                  Submit for review
                </button>
              )}
              {role === "historian" && s.phase === "Review" && (
                <button
                  className="primary"
                  onClick={() => send({ action: "publish" })}
                >
                  Publish finding
                </button>
              )}
              {role === "examiner" &&
                s.pending &&
                (blank ? ["yes", "no"] : ["yes", "no", "blank"]).map(
                  (answer) => (
                    <button
                      key={answer}
                      onClick={() =>
                        send({ action: "record", test: s.pending, answer })
                      }
                    >
                      Record {answer}
                    </button>
                  ),
                )}
              {role === "examiner" &&
                s.phase === "Study" &&
                !!active.length && <Correction readings={active} send={send} />}
            </>
          )}
        </section>
        <section>
          {c.tests.map((t) => (
            <div className="test" key={t.id}>
              <b>{t.id}</b>
              <div>
                {fact(t)}
                <br />
                <span>
                  {t.cost} cr · {t.patches.join(" + ")}
                </span>
              </div>
              {s.available.includes(t.id) &&
              s.phase === "Study" &&
              role === "curator" &&
              !locked ? (
                <button
                  onClick={() => send({ action: "authorise", test: t.id })}
                >
                  Use {t.id}
                </button>
              ) : (
                <b>
                  {s.readings.find((r) => r.test === t.id)?.answer ||
                    (s.pending === t.id
                      ? "Pending"
                      : s.available.includes(t.id)
                        ? "Available"
                        : "Locked")}
                </b>
              )}
            </div>
          ))}
        </section>
      </div>
      <aside>
        <h2>Inspection policy</h2>
        <section>
          {plan ? (
            <>
              <small>Preferred decision</small>
              <h2>{plan.choices[0]?.id || plan.reason}</h2>
              <p>{plan.states} states · lower is better</p>
              <Branches items={plan.choices} />
            </>
          ) : (
            "Evaluating…"
          )}
        </section>
        <Proof f={s.finding} />
      </aside>
    </div>
  );
}
function Archive() {
  const { s, id, url, path, run, go, c } = useDesk(),
    [events, set] = useState(null),
    [preview, show] = useState(null),
    [allow, change] = useState(c.allowance);
  useEffect(() => {
    run(async () => set(await api(path + "/events")));
  }, [s.version]);
  const compare = (q) =>
    run(async () => show(await api(url("/analysis") + "&" + q)));
  const bundle = events && {
    id,
    source: s.source,
    events: events.filter((e) => e.version <= s.version),
    state: s,
  };
  return (
    <div className="columns">
      <div>
        <div className="line">
          <h2>Journal · v{s.version}</h2>
          <button onClick={() => window.print()}>Print finding</button>
        </div>
        <Proof f={s.finding} />
        {bundle && (
          <a
            className="button"
            download={id + "-v" + s.version + ".json"}
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(bundle))
            }
          >
            Export evidence
          </a>
        )}
        <section>
          <button onClick={() => go(0)}>v0 · Sealed</button>{" "}
          <button onClick={() => go()}>Live version</button>
          {events?.map((e) => (
            <div className="event" key={e.version}>
              <button
                aria-pressed={s.version === e.version}
                onClick={() => go(e.version)}
              >
                v{e.version}
              </button>
              <div>
                <b>{e.actor}</b> · {e.command.action} {e.command.test}{" "}
                {e.command.answer}
                {e.command.reason && (
                  <p>Correction reason · {e.command.reason}</p>
                )}
                {e.command.test &&
                  ["record", "revise"].includes(e.command.action) &&
                  events.find(
                    (x) =>
                      x.version > e.version &&
                      x.command.test === e.command.test &&
                      x.command.action === "revise",
                  ) && <b> · Superseded</b>}
                <div>
                  {e.snapshot.phase} · {e.at}
                </div>
                <code>{e.requestId}</code>
              </div>
            </div>
          ))}
        </section>
      </div>
      <aside>
        <h2>Research copy</h2>
        <section>
          <p>Compare without refunding resources or changing the journal.</p>
          {s.readings.map((r) => (
            <p key={r.test}>
              {r.test} · {r.answer} · rev {r.revision}{" "}
              <button onClick={() => compare("omit=" + r.test)}>
                Omit {r.test}
              </button>
            </p>
          ))}
          <label>
            Box allowance
            <input
              type="number"
              min="0"
              max="12"
              value={allow}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <button onClick={() => compare("allowance=" + allow)}>
            Test allowance
          </button>{" "}
          <button onClick={() => compare("model=constant")}>
            Constant model
          </button>
          {preview && (
            <>
              <h3>Temporary result</h3>
              <Finding f={preview} />
              {preview.candidates.slice(0, 5).map((x) => (
                <p key={x.key}>
                  {x.key} · {x.score.toFixed(4)}
                </p>
              ))}
            </>
          )}
        </section>
      </aside>
    </div>
  );
}
function useFolio(path, cut) {
  const [s, set] = useState(),
    [error, fail] = useState(""),
    generation = useRef(0);
  async function refresh() {
    const n = ++generation.current;
    try {
      const data = await api(path + (cut == null ? "" : "?at=" + cut));
      if (n === generation.current) {
        set((old) => (old?.version === data.version ? old : data));
        fail("");
      }
    } catch (e) {
      if (n === generation.current)
        fail(e.status ? "Rejected · " + e.message : "Disconnected · retrying");
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(() => {
      if (cut == null || !generation.current) refresh();
    }, 4000);
    return () => {
      clearInterval(t);
      generation.current++;
    };
  }, [path, cut]);
  return { s, error, refresh };
}
function Desk({ id, cut, role, logout }) {
  const path = "api/folio/" + id,
    { s, error, refresh } = useFolio(path, cut),
    [msg, note] = useState(""),
    [busy, wait] = useState(false),
    [pending, retry] = useState(null),
    [name, edit] = useState(id);
  const [, params] = useSearchParams(),
    where = useLocation();
  const go = (at) => params({ id, ...(at == null ? {} : { at }) });
  const run = async (fn) => {
    try {
      await fn();
    } catch (e) {
      note("Rejected · " + e.message);
    }
  };
  async function send(body) {
    if (busy) return;
    const cmd = body.key
      ? body
      : { ...body, version: s.version, key: crypto.randomUUID() };
    wait(true);
    note("Pending · waiting for confirmation");
    try {
      const v = await api(path, cmd);
      note("Accepted · v" + v.version + " · " + cmd.action);
      retry(null);
    } catch (e) {
      retry(e.status && e.status < 500 ? null : cmd);
      note(
        e.status ? "Rejected · " + e.message : "Disconnected · result unknown",
      );
    } finally {
      wait(false);
      refresh();
    }
  }
  const url = (suffix) => path + suffix + "?at=" + s.version;
  const link = (route) =>
    route + "?id=" + id + (cut == null ? "" : "&at=" + cut);
  return (
    <>
      <header>
        <div className="wrap line">
          <div className="brand">
            <Seal />
            Palimpsest
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              params({ id: name });
            }}
          >
            <input
              aria-label="Folio"
              pattern="[a-z0-9\\-]{1,40}"
              required
              value={name}
              onChange={(e) => edit(e.target.value)}
            />
            <button>Load</button>
          </form>
          <span>
            {role} <button onClick={logout}>Sign out</button>
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="line title">
          <div>
            <small>
              Royal Archive / {id} / v{s?.version ?? "…"} ·{" "}
              {cut == null ? "Live" : "Historical"}
            </small>
            <h1>{s?.source.collection.name || "Reading the archive…"}</h1>
          </div>
          {s && (
            <b className="badgeText">
              {s.phase} · {s.budget} credits
            </b>
          )}
        </div>
        <nav>
          {[
            ["/", "Reading table"],
            ["/lab", "Inspections"],
            ["/ledger", "Journal"],
          ].map(([route, label]) => (
            <NavLink end to={link(route)} key={route}>
              {label}
            </NavLink>
          ))}
          {cut != null && <button onClick={() => go()}>Live</button>}
        </nav>
        {(error || msg) && (
          <div role="status" className="notice">
            {error || msg}{" "}
            <button
              onClick={() => {
                note("");
                refresh();
              }}
            >
              Refresh
            </button>
            {pending && (
              <button onClick={() => send(pending)}>Retry same command</button>
            )}
          </div>
        )}
        {s && (
          <Folio.Provider
            value={{
              s,
              id,
              c: s.source.collection,
              path,
              url,
              role,
              send,
              run,
              go,
              locked: cut != null || busy || !!error || !!pending,
            }}
          >
            <Finding f={s.finding} />
            <Routes key={s.version}>
              <Route path="/" element={<Table />} />
              <Route path="/lab" element={<Lab />} />
              <Route path="/ledger" element={<Archive />} />
            </Routes>
            <footer>
              {s.modelVersion} · model {s.modelRevision.slice(0, 12)} ·
              collection {s.collectionRevision.slice(0, 12)} · {id} / v
              {s.version}
            </footer>
          </Folio.Provider>
        )}
      </main>
    </>
  );
}
function App() {
  const [role, enter] = useState(sessionStorage.role),
    [expired, expire] = useState(false),
    [q] = useSearchParams();
  const id = q.get("id") || "citadel",
    cut = q.get("at");
  function logout(late) {
    sessionStorage.removeItem("role");
    sessionStorage.removeItem("token");
    store.dispatch(pins.actions.set(""));
    enter("");
    expire(late);
  }
  useEffect(() => {
    const f = () => logout(true);
    window.addEventListener("expired", f);
    return () => window.removeEventListener("expired", f);
  }, []);
  useEffect(() => {
    store.dispatch(pins.actions.set(""));
  }, [id, cut]);
  if (!role) return <Login enter={enter} expired={expired} />;
  if (!/^[a-z0-9-]{1,40}$/.test(id) || (cut != null && !/^\d+$/.test(cut)))
    return <a href="#/">Invalid folio · Return</a>;
  return (
    <Desk
      key={id + ":" + cut}
      id={id}
      cut={cut}
      role={role}
      logout={() => logout(false)}
    />
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
