import { useState } from "react";
import {
  csv,
  numeric,
  record,
  type Recorder,
  type Sample,
} from "../../../simulation/cell/commission/diagnostics";
import {
  current,
  type Session,
  type State,
} from "../../../simulation/cell/commission/session";
import type {
  Settings,
  Signal,
} from "../../../simulation/cell/commission/model";
import { fmt, Toggle } from "../shared";

export const show = (v: Signal | undefined) =>
  v === undefined ? "—" : typeof v === "number" ? fmt(v, 5) : String(v);
export type Edit = (changes: Partial<Settings>) => void;
export function defaults(s: State): Recorder {
  const p = s.plant;
  const keys =
    p.kind === "line"
      ? ["Field.B1", "I.AtTransfer", "Q.Extend", "Stroke.m"]
      : p.kind === "axis"
        ? ["Reference", "Position", "Following", "Current.A"]
        : p.c.axes
            .slice(0, 2)
            .map((b) => b.name + ".x")
            .concat("Group.error");
  return { keys, interval: 10, trigger: "", level: 0.5, direction: "rising" };
}
interface Tools {
  session: Session;
  cfg: Recorder;
  change: (r: Recorder) => void;
}
export function Watch({
  session: h,
  cfg,
  change,
  edit,
  baseline,
}: { edit: Edit; baseline?: State } & Tools) {
  const [filter, search] = useState("");
  const [only, focus] = useState(false);
  const s = current(h),
    w = s.watch;
  let i = h.cursor - 1;
  while (i > 0 && h.entries[i].state.time === s.time) i--;
  const previous = h.entries[i]?.state.watch;
  const force = s.config.force;
  return (
    <>
      <div className="vc-row">
        <h3>Watch table</h3>
        <input
          aria-label="Filter variables"
          value={filter}
          placeholder="Filter variables"
          onChange={(e) => search(e.target.value)}
        />
        <Toggle label="Selected only" on={only} set={focus} />
      </div>
      <small>
        I = latched input · Q = output request · select up to six recorder
        channels. Previous values refer to the prior scan.
      </small>
      {s.plant.kind === "line" && (
        <div className="vc-row">
          <small>Virtual inputs only. Overrides invalidate acceptance.</small>
          <button onClick={() => edit({ force: {} })}>Release all</button>
        </div>
      )}
      <div className="ic-table">
        <table>
          <thead>
            <tr>
              <th>Plot</th>
              <th>Variable</th>
              <th>Previous</th>
              <th>Current</th>
              {baseline && <th>Saved</th>}
              <th>Override</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(w)
              .filter(
                ([k]) =>
                  k.toLowerCase().includes(filter.toLowerCase()) &&
                  (!only || cfg.keys.includes(k)),
              )
              .map(([k, v]) => {
                const chosen = cfg.keys.includes(k),
                  bit = k.slice(2) as keyof Settings["force"];
                const can = [
                  "I.AtTransfer",
                  "I.AtCamera",
                  "I.OutLimit",
                  "I.InLimit",
                ].includes(k);
                return (
                  <tr
                    key={k}
                    className={
                      can && force[bit] !== undefined ? "ic-forced" : ""
                    }
                  >
                    <td>
                      {typeof v !== "string" && (
                        <input
                          type="checkbox"
                          aria-label={"Record " + k}
                          checked={chosen}
                          disabled={!chosen && cfg.keys.length >= 6}
                          onChange={() =>
                            change({
                              ...cfg,
                              keys: chosen
                                ? cfg.keys.filter((n) => n !== k)
                                : [...cfg.keys, k],
                            })
                          }
                        />
                      )}
                    </td>
                    <th>{k}</th>
                    <td>{show(previous?.[k])}</td>
                    <td className={previous?.[k] !== v ? "vc-true" : ""}>
                      {show(v)}
                    </td>
                    {baseline && <td>{show(baseline.watch[k])}</td>}
                    <td>
                      {can && (
                        <select
                          aria-label={"Force " + k}
                          value={String(force[bit] ?? "")}
                          onChange={(e) => {
                            const next = { ...force };
                            if (e.target.value === "") delete next[bit];
                            else next[bit] = e.target.value === "true";
                            edit({ force: next });
                          }}
                        >
                          <option value="">Field</option>
                          <option value="true">Forced 1</option>
                          <option value="false">Forced 0</option>
                        </select>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!s.cycle && (
        <p>Step one scan to sample the I/O and internal variables.</p>
      )}
    </>
  );
}
function download(data: Sample[], keys: string[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv(data, keys)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "commissioning-" + data[0].time + "ms.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function Traces({
  session: h,
  cfg,
  change,
  baseline,
}: { baseline: Sample[] } & Tools) {
  const [span, zoom] = useState(2000);
  const [a, cursorA] = useState<number>();
  const [b, cursorB] = useState<number>();
  const [triggered, trigger] = useState(false);
  const s = current(h);
  const capture = record(
    h.entries
      .slice(0, h.cursor + 1)
      .map((e) => e.state)
      .filter((v) => v.cycle > 0),
    cfg,
  );
  const end =
    triggered && capture.trigger >= 0
      ? Math.min(s.time, capture.trigger + span * 0.7)
      : s.time;
  const start = Math.max(0, end - span);
  const data = capture.data.filter((r) => r.time >= start && r.time <= end);
  const base = baseline;
  const pos = (n: number) => (600 * (n - start)) / Math.max(1, end - start);
  const A = data.find((v) => v.time >= (a ?? 0)) ?? data.at(-1),
    B = data.find((v) => v.time >= (b ?? Infinity)) ?? data.at(-1);
  return (
    <>
      <div className="vc-row">
        <h3>Signal recorder</h3>
        <button
          disabled={!data.length || !cfg.keys.length}
          onClick={() => download(data, cfg.keys)}
        >
          Export visible CSV
        </button>
      </div>
      <div className="ic-controls">
        <label>
          Minimum interval{" "}
          <select
            value={cfg.interval}
            onChange={(e) => change({ ...cfg, interval: +e.target.value })}
          >
            {[1, 10, 20, 50, 100, 200].map((n) => (
              <option key={n} value={n}>
                {n} ms
              </option>
            ))}
          </select>
        </label>
        <label>
          Window{" "}
          <select value={span} onChange={(e) => zoom(+e.target.value)}>
            {[250, 500, 1000, 2000, 5000, 10000, 30000].map((n) => (
              <option key={n} value={n}>
                {n} ms
              </option>
            ))}
          </select>
        </label>
        <label>
          Trigger{" "}
          <select
            value={cfg.trigger}
            onChange={(e) => change({ ...cfg, trigger: e.target.value })}
          >
            <option value="">Free run</option>
            {Object.keys(s.watch)
              .filter((k) => typeof s.watch[k] !== "string")
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
        </label>
        <select
          aria-label="Trigger direction"
          value={cfg.direction}
          onChange={(e) =>
            change({
              ...cfg,
              direction: e.target.value as Recorder["direction"],
            })
          }
        >
          <option>rising</option>
          <option>falling</option>
        </select>
        <label>
          Level{" "}
          <input
            type="number"
            step="any"
            value={cfg.level}
            onChange={(e) => change({ ...cfg, level: Number(e.target.value) })}
          />
        </label>
        <Toggle label="Centre on trigger" on={triggered} set={trigger} />
      </div>
      <small>
        Recorded at scan boundaries. Digital levels use 0 and 1. Select channels
        in Watch.{" "}
        {capture.trigger >= 0
          ? "First crossing at " + capture.trigger + " ms."
          : cfg.trigger
            ? "Waiting for crossing."
            : ""}{" "}
        {base.length > 0 &&
          "Dashed overlay shows the saved run aligned by elapsed motion time."}
      </small>
      {data.length && A && B ? (
        <>
          <div className="vc-row">
            <code>
              {start} – {fmt(end, 0)} ms
            </code>
            <code>Δt {B.time - A.time} ms</code>
          </div>
          {cfg.keys.map((key) => {
            const values = data.map((r) => numeric(r.watch[key]));
            const saved = base.filter((r) => r.watch[key] !== undefined);
            const all = [...values, ...saved.map((r) => numeric(r.watch[key]))];
            const lo = Math.min(0, ...all),
              hi = Math.max(0, ...all),
              digital = typeof s.watch[key] === "boolean";
            const y = (n: number) => 66 - (58 * (n - lo)) / (hi - lo || 1);
            function plot(rows: Sample[], shift: number) {
              return rows
                .map(
                  (r, j) =>
                    (j ? (digital ? "H" : "L") : "M") +
                    pos(r.time + shift) +
                    (j && digital ? "V" : " ") +
                    y(numeric(r.watch[key])),
                )
                .join(" ");
            }
            const origin = s.time - s.runningMs;
            const baseStart = base[0]?.time ?? 0;
            return (
              <div key={key} className="ic-trace">
                <div className="vc-row">
                  <b>{key}</b>
                  <code>
                    A {show(A.watch[key])} · B {show(B.watch[key])} · Δ{" "}
                    {fmt(numeric(B.watch[key]) - numeric(A.watch[key]), 5)}
                  </code>
                </div>
                <svg
                  viewBox="0 0 600 74"
                  preserveAspectRatio="none"
                  aria-label={key + " recorded values"}
                >
                  {[8, 37, 66].map((v) => (
                    <path key={v} d={"M0 " + v + "H600"} stroke="var(--line)" />
                  ))}
                  <path
                    d={plot(saved, origin - baseStart)}
                    fill="none"
                    stroke="var(--violet)"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={plot(data, 0)}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2}
                  />
                  {[A.time, B.time, capture.trigger]
                    .filter((t) => t >= start && t <= end)
                    .map((t, j) => (
                      <path
                        key={j}
                        d={"M" + pos(t) + " 0v74"}
                        stroke={
                          ["var(--vc-gold)", "var(--vc-ok)", "var(--vc-bad)"][j]
                        }
                      />
                    ))}
                </svg>
                <small>
                  {fmt(lo, 5)} … {fmt(hi, 5)}
                </small>
              </div>
            );
          })}
          <label>
            Cursor A · {A.time} ms
            <input
              type="range"
              min={start}
              max={end}
              value={A.time}
              onChange={(e) => cursorA(+e.target.value)}
            />
          </label>
          <label>
            Cursor B · {B.time} ms
            <input
              type="range"
              min={start}
              max={end}
              value={B.time}
              onChange={(e) => cursorB(+e.target.value)}
            />
          </label>
        </>
      ) : (
        <p>Run a scan to capture samples.</p>
      )}
    </>
  );
}
export function Timeline({
  session: h,
  go,
}: {
  session: Session;
  go: (n: number) => void;
}) {
  const [filter, choose] = useState("Alarms");
  const events = h.entries
    .slice(0, h.cursor + 1)
    .flatMap(({ state }, i) => state.events.map((e) => ({ ...e, i })));
  const rows = events
    .filter(
      (e) =>
        filter === "All" ||
        (filter === "Alarms"
          ? ["Active", "Cleared", "Acknowledged"].includes(e.type)
          : e.type === filter),
    )
    .reverse();
  return (
    <>
      <div className="vc-row">
        <h3>Event history</h3>
        <select
          value={filter}
          aria-label="Event type"
          onChange={(e) => choose(e.target.value)}
        >
          {[
            "Alarms",
            "All",
            "Scan",
            "Control",
            "Signal",
            "Motion",
            "Sequence",
            "Injection",
            "Operator",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <small>
        Newest first · select a timestamp to restore its end-of-scan snapshot.
        Showing up to 200 events.
      </small>
      <div className="ic-table">
        <table>
          <thead>
            <tr>
              <th>ms</th>
              <th>Scan</th>
              <th>Origin</th>
              <th>Event</th>
              <th>Severity</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 200).map((e, j) => (
              <tr key={j}>
                <td>
                  <button onClick={() => go(e.i)}>{e.at}</button>
                </td>
                <td>{e.scan}</td>
                <td>{e.source}</td>
                <td>{e.type}</td>
                <td>{e.severity}</td>
                <td>{e.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>No events in this filter at the selected time.</p>}
    </>
  );
}
