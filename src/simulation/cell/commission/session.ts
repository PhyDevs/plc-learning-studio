import { arcScale } from "../systems";
import { newLine, lineStep, type Line } from "./line";
import { newAxis, axisStep, type AxisPlant } from "./axis";
import { newGroup, groupStep, type GroupPlant } from "./group";
import {
  individual,
  injected,
  settings,
  applicable,
  type Mode,
  type Asset,
  type Context,
  type Request,
  type Fault,
  type Settings,
} from "./model";
import {
  transitions,
  type Alarms,
  type Event,
  type Sample,
} from "./diagnostics";

type Plant = Line | AxisPlant | GroupPlant;
export type Action =
  | { type: "Scan"; ms: number; request?: Request }
  | { type: "Configure"; changes: Partial<Settings> }
  | { type: "Acknowledge" | "Reset" };
export interface State extends Sample {
  id: Asset;
  plant: Plant;
  mode: Mode;
  config: Settings;
  alarms: Alarms;
  events: Event[];
  runningMs: number;
  injected: Fault | null;
  recovery: boolean;
  tainted: boolean;
  abnormal: boolean;
  result: string;
  passed: boolean;
}
export function initial(id: Asset, f: Fault | null = null): State {
  if (f && !applicable(id).includes(f))
    throw new RangeError("Incompatible fixture");
  const plant =
    id === "line" ? newLine() : individual(id) ? newAxis(id) : newGroup(id);
  return {
    id,
    plant,
    mode: "Idle",
    cycle: 0,
    time: 0,
    config: settings(f),
    watch: { State: "Idle" },
    alarms: {},
    events: [],
    runningMs: 0,
    injected: null,
    recovery: false,
    tainted: false,
    abnormal: false,
    result: "Awaiting automatic cycle",
    passed: false,
  };
}
export function terminal(s: State) {
  return s.mode === "Complete" || s.mode === "Tripped";
}
function criteria(s: State) {
  const p = s.plant;
  const checks: [string, boolean][] = [
    ["No forced or manual intervention", !s.tainted],
    p.kind === "group"
      ? ["No member trip", !p.g.plc.fault]
      : ["No process discrepancy", !s.abnormal],
  ];
  if (p.kind === "line") {
    checks.push(
      ["One correctly routed part", p.cell.passed === 1 && !p.cell.errors],
      ["Inspection ≥300 ms", p.exposed >= 300],
      ["Cycle ≤9 s", p.elapsed <= 9000],
    );
  } else if (p.kind === "axis") {
    const k = arcScale(p.p.rig);
    checks.push(
      [
        p.p.rig.rotary ? "Load 2 rad ±0.02 rad" : "Load 200 mm ±2 mm",
        Math.abs(p.a.station.load.x * k - 0.2) <= 0.002,
      ],
      [
        p.p.rig.rotary ? "Peak following ≤0.05 rad" : "Peak following ≤5 mm",
        p.peak * k <= 0.005,
      ],
      [
        "Drive ready and referenced",
        p.a.station.motor.enabled && p.a.station.motor.homed,
      ],
      ["Move ≤4 s", p.elapsed <= 4000],
    );
  } else {
    const k = p.c.machine;
    if (k === "web")
      checks.push(["Tension within 0.6 N after 1.4 s", p.latePeak < 0.6]);
    else if (k === "saw" || k === "tracking")
      checks.push(
        [
          "At least one pulse and no missed windows",
          p.g.plc.success > 0 && !p.g.plc.missed,
        ],
        [
          "Every pulse within 2 mm and 0.012 m/s",
          p.g.registered > 0 && p.g.plc.success === p.g.registered,
        ],
      );
    else if (k === "gear" || k === "cam")
      checks.push(["Phase within 0.06 rad after 1.4 s", p.latePeak < 0.06]);
    else
      checks.push(
        ["Peak path or skew error ≤2 mm", p.peak <= 0.002],
        [
          "Complete transfer",
          p.g.plc.step === "Done" && (k !== "xyz" || p.g.plc.success === 1),
        ],
      );
  }
  return checks;
}
export const assessment = (s: State) => criteria(s);
function configure(s: State, changes: Partial<Settings>) {
  const p = {
    ...s.config,
    ...changes,
    force: { ...(changes.force ?? s.config.force) },
  };
  const good = (n: number, min: number, max: number) =>
    Number.isFinite(n) && n >= min && n <= max;
  if (
    (p.fault && !applicable(s.id).includes(p.fault)) ||
    !good(p.travel, 0.05, 0.5) ||
    !good(p.network, 1, 500) ||
    !good(p.speed, 0.3, 1.5) ||
    !good(p.gain, 1, 60) ||
    !good(p.limit, 0.1, 8) ||
    !good(p.flow, 0.00002, 0.001) ||
    !good(p.air, 0, 600000) ||
    ![p.on, p.every, p.after, p.member].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= 2000,
    ) ||
    (s.plant.kind === "group" && !s.plant.c.axes[p.member]) ||
    !Object.keys(p.force).every((k) =>
      ["AtTransfer", "OutLimit", "AtCamera", "InLimit"].includes(k),
    )
  )
    throw new RangeError("Unsupported diagnostic settings");
  return p;
}
export function update(prev: State, action: Action): State {
  const s: State = { ...prev, events: [] };
  const event = (
    type: Event["type"],
    source: string,
    text: string,
    at = s.time,
    severity: Event["severity"] = "Info",
  ) => s.events.push({ at, type, source, text, severity, scan: s.cycle });
  function alarms(keys: string[], ack = false) {
    const changes = transitions(
      s.alarms,
      keys,
      s.time,
      s.mode === "Tripped",
      ack,
    );
    s.alarms = changes.alarms;
    for (const a of changes.events)
      event(a.type, a.source, a.text, s.time, a.severity);
  }
  if (action.type === "Configure") {
    s.config = configure(s, action.changes);
    const changes = Object.entries(action.changes).map(([k, v]) =>
      k === "fault" ? "test condition changed" : k + " = " + JSON.stringify(v),
    );
    event("Operator", "Setup", changes.join(", "));
    if (!s.config.fault && s.injected) {
      s.injected = null;
      event("Injection", "Test port", "Disturbance removed");
    }
    return s;
  }
  if (action.type === "Acknowledge") {
    alarms(Object.keys(s.alarms), true);
    event("Operator", "Panel", "Acknowledged active alarms");
    return s;
  }
  if (action.type === "Reset") {
    if (
      (s.mode === "Manual" ||
        s.mode === "Automatic" ||
        s.mode === "Stopping") &&
      s.injected !== "recovery"
    ) {
      event(
        "Operator",
        "Panel",
        "Use controlled stop before resetting a moving fixture",
      );
      return s;
    }
    if (
      s.mode === "Tripped" &&
      (s.injected || Object.values(s.alarms).some((a) => !a.acknowledged))
    ) {
      event(
        "Operator",
        "Panel",
        "Reset denied · remove the disturbance and acknowledge first",
      );
      return s;
    }
    const tripped = s.mode === "Tripped";
    const next = initial(s.id);
    if (s.injected === "recovery") {
      event(
        "Operator",
        "Panel",
        "Reset denied · recovery request still active",
      );
      return s;
    }
    alarms([]);
    event("Operator", "Panel", "Fixture reset · start inhibited");
    return {
      ...next,
      time: s.time,
      config: { ...s.config, force: {} },
      events: s.events,
      recovery: tripped || s.recovery,
    };
  }
  if (action.type !== "Scan" || terminal(prev)) return s;
  const { ms, request } = action;
  if (!Number.isInteger(ms) || ms < 1 || ms > 50)
    throw new RangeError("Scan period");
  const f = injected(s.config, s.cycle);
  s.cycle++;
  event("Scan", "PLC", "Input image · " + ms + " ms");
  if (f !== s.injected)
    event(
      "Injection",
      "Test port",
      f ? "Disturbance active" : "Disturbance cleared",
    );
  s.injected = f;
  if (request) event("Operator", "Panel", request);
  const p = s.plant;
  if (request === "Stop" && s.mode !== "Idle") s.mode = "Stopping";
  if (request === "Start" || request === "Manual" || request === "Home") {
    if (s.mode !== "Idle")
      event("Operator", "Panel", "Busy · stop or reset first");
    else if (
      p.kind === "axis" &&
      request === "Home" &&
      !p.a.station.motor.enabled
    )
      event("Operator", "Panel", "Enable first");
    else if (
      p.kind === "axis" &&
      request !== "Home" &&
      (s.recovery || request === "Manual") &&
      (!p.a.station.motor.homed || !p.a.station.motor.enabled)
    )
      event("Operator", "Panel", "Enable and reference first");
    else {
      s.mode = request === "Start" ? "Automatic" : "Manual";
      s.runningMs = 0;
    }
  }
  const ctx: Context = {
    ms,
    request: s.mode === "Idle" && request === "Home" ? undefined : request,
    mode: s.mode,
    settings: s.config,
    fault: f,
    time: s.time,
    cycle: s.cycle,
  };
  const data =
    p.kind === "line"
      ? lineStep(p, ctx)
      : p.kind === "axis"
        ? axisStep(p, ctx)
        : groupStep(p, ctx);
  if (s.mode === "Manual" || s.mode === "Automatic") s.runningMs += ms;
  s.plant = data.plant;
  s.watch = data.watch;
  s.tainted ||=
    Object.keys(s.config.force).length > 0 ||
    (s.mode === "Manual" &&
      request !== "Home" &&
      !(p.kind === "axis" && p.homeOnly));
  if (s.mode === "Automatic" && p.kind !== "group")
    s.abnormal ||= data.issues.some((v) => !v.includes("Effort limited"));
  if (data.failed) s.mode = "Tripped";
  else if (data.halted) {
    s.mode = "Complete";
    s.result = "Controlled stop · reset before restart";
  } else if (data.complete) {
    if (
      p.kind === "axis" &&
      data.plant.kind === "axis" &&
      data.plant.homeOnly
    ) {
      s.plant = { ...data.plant, homeOnly: false, elapsed: 0, peak: 0 };
      s.mode = "Idle";
      s.recovery = false;
    } else {
      s.mode = "Complete";
      const failed = criteria(s).filter((pair) => !pair[1]);
      s.passed = failed.length === 0;
      s.result = s.passed
        ? "Accepted · observed criteria met"
        : "Review · " + failed.map((pair) => pair[0]).join(" / ");
    }
  }
  if (s.mode === "Tripped")
    s.result = "Interrupted · restore conditions and acknowledge";
  for (const msg of data.events) event("Motion", "Equipment", msg.text, msg.at);
  if (data.watch["Drive.updates"])
    event(
      "Control",
      "Drive",
      data.watch["Drive.updates"] + " current updates in interval",
      s.time + ms,
    );
  s.time += ms;
  for (const [k, v] of Object.entries(s.watch)) {
    if (
      prev.watch[k] !== v &&
      (typeof v === "boolean" ||
        typeof v === "string" ||
        k === "PLC.Step" ||
        k === "Terminal.V" ||
        k === "Sensor.V" ||
        k === "I.PressureRaw")
    )
      event(
        k === "State" || k === "PLC.Step"
          ? "Sequence"
          : k.startsWith("Q.")
            ? "Motion"
            : "Signal",
        k,
        String(v),
      );
  }
  if (s.mode !== prev.mode) event("Sequence", "Owner", s.mode);
  if (s.mode === "Tripped" && data.issues.every((k) => s.alarms[k]))
    data.issues.push("Owner | Sequence interrupted");
  alarms(data.issues);
  return s;
}

// Each entry owns a complete immutable engine state and the action that
// produced it. Replaying recalculates successors. New edits fork the run.
export const capacity = 1200;
export interface Entry {
  state: State;
  action?: Action;
}
export interface Session {
  entries: Entry[];
  cursor: number;
}
export const session = (id: Asset, f: Fault | null = null): Session => ({
  entries: [{ state: initial(id, f) }],
  cursor: 0,
});
export const current = (h: Session) => h.entries[h.cursor].state;
export function apply(h: Session, action: Action): Session {
  const state = update(current(h), action);
  const entries = h.entries.slice(
    Math.max(0, h.cursor - capacity + 2),
    h.cursor + 1,
  );
  entries.push({ state, action });
  return { entries, cursor: entries.length - 1 };
}
export function seek(h: Session, index: number): Session {
  return {
    ...h,
    cursor: Math.max(0, Math.min(h.entries.length - 1, Math.trunc(index))),
  };
}
export function forward(h: Session): Session {
  const cursor = h.cursor + 1,
    action = h.entries[cursor]?.action;
  if (!action) return h;
  const entries = h.entries.slice();
  entries[cursor] = { state: update(current(h), action), action };
  return { entries, cursor };
}

// A single PLC scan may follow several zero-time edits or acknowledgements.
// Preserve their order. Next deliberately advances only one recorded action.
export function nextScan(history: Session, ms: number) {
  let h = history;
  while (h.cursor < h.entries.length - 1) {
    h = forward(h);
    if (h.entries[h.cursor].action?.type === "Scan") return h;
  }
  return terminal(current(h)) ? h : apply(h, { type: "Scan", ms });
}
