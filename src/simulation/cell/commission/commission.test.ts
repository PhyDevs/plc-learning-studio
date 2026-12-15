import { describe, it, expect } from "vitest";
import { cases, faultNames } from "../../../content/cell/commissioning";
import {
  apply,
  current,
  forward,
  nextScan,
  seek,
  session,
  update,
  initial,
  capacity,
  terminal,
  type State,
} from "./session";
import { record, csv, transitions } from "./diagnostics";
import {
  applicable,
  assets,
  faults,
  injected,
  settings,
  type Request,
  type Asset,
} from "./model";

function scan(s: State, request?: Request, ms = 20) {
  return update(s, { type: "Scan", request, ms });
}
function run(s: State, n = 600, request?: Request) {
  for (let i = 0; i < n && !terminal(s); i++)
    s = scan(s, i ? undefined : request);
  return s;
}
const config = (s: State, changes: Partial<State["config"]>) =>
  update(s, { type: "Configure", changes });
describe("commissioning cases and physical acceptance", () => {
  it.each(assets)("accepts nominal automatic operation on %s", (id) => {
    const s = run(initial(id), 600, "Start");
    expect(s.result).toContain("Accepted");
    expect(s.mode).toBe("Complete");
    expect(s.passed).toBe(true);
  });
  it.each(cases)("$title reproduces an observed failure", (t) => {
    const s = run(initial(t.id, t.fault), 600, "Start");
    expect(terminal(s)).toBe(true);
    expect(s.passed).toBe(false);
    expect(s.mode === "Tripped" || s.result.startsWith("Review")).toBe(true);
    expect(s.time).toBeGreaterThan(0);
  });
  it("only offers compatible injections and names every one", () => {
    const available = new Set(assets.flatMap(applicable));
    expect(available).toEqual(new Set(Object.values(faults).flat()));
    expect(available).toEqual(new Set(Object.keys(faultNames)));
    expect(() => initial("screw", "phase")).toThrow();
    expect(() => config(initial("rack"), { gain: Infinity })).toThrow();
  });
  it("distinguishes a wire break from a mapped but wrong input", () => {
    const broken = run(initial("line", "wire"), 108, "Start").watch;
    const mapped = run(initial("line", "map"), 108, "Start").watch;
    expect(broken["Sensor.V"]).toBe(24);
    expect(broken["Terminal.V"]).toBe(0);
    expect(mapped["Terminal.V"]).toBe(24);
    expect(mapped["Module.DI0"]).toBe(true);
    expect(mapped["I.AtTransfer"]).toBe(broken["I.AtTransfer"]);
  });
  it("distinguishes air, mechanical and feedback failures under identical requests", () => {
    const read = (f: "leak" | "weight" | "noEnd" | "blocked") =>
      run(initial("line", f), 140, "Start").watch;
    const leak = read("leak"),
      heavy = read("weight"),
      blind = read("noEnd"),
      blocked = read("blocked");
    for (const w of [leak, heavy, blind, blocked])
      expect(w["Q.Extend"]).toBe(true);
    expect(leak["Chamber.kPa"]).toBeLessThan(Number(heavy["Chamber.kPa"]));
    expect(heavy["Stroke.m"]).toBe(0);
    expect(blind["Stroke.m"]).toBeCloseTo(0.3);
    expect(blind["I.OutLimit"]).toBe(false);
    expect(blocked["Valve.Extend"]).toBe(false);
  });
  it("propagates physical inertia to torque, position and following error", () => {
    const normal = run(initial("belt"), 24, "Start").watch;
    const heavy = run(initial("belt", "mass"), 24, "Start").watch;
    expect(heavy.Inertia).toBeGreaterThan(Number(normal.Inertia));
    expect(heavy.Position).not.toBeCloseTo(Number(normal.Position), 4);
    expect(heavy.Effort).not.toBeCloseTo(Number(normal.Effort), 3);
    expect(heavy["Peak error"]).toBeGreaterThan(Number(normal["Peak error"]));
  });
  it("separates hard switch contact from target rejection", () => {
    const hard = run(initial("screw", "travel"), 250, "Start");
    const soft = run(initial("screw", "soft"), 250, "Start");
    expect(hard.watch["I.HardwareLimit"]).toBe(true);
    expect(soft.watch["I.HardwareLimit"]).toBe(false);
    expect(hard.watch.Position).toBeGreaterThan(Number(soft.watch.Position));
  });
  it("rejects a completed stroke under input forcing", () => {
    let s = scan(
      config(initial("line"), { force: { AtTransfer: false } }),
      "Start",
    );
    s = run(config(s, { force: {} }));
    expect(s.mode).toBe("Complete");
    expect(s.passed).toBe(false);
  });
  it("permits acceptance based on behavior when a scheduled fault never occurs", () => {
    const s = run(
      config(initial("screw", "jam"), { after: 1000 }),
      600,
      "Start",
    );
    expect(s.passed).toBe(true);
  });
});
describe("diagnostics, conditions and recovery", () => {
  it("keeps an active alarm on acknowledgement and rearms after clearance", () => {
    const key = "B1 | Invalid feedback";
    const active = transitions({}, [key], 40, false);
    const ack = transitions(active.alarms, [key], 60, false, true);
    expect(ack.alarms[key]).toMatchObject({ at: 40, acknowledged: true });
    expect(transitions(ack.alarms, [key], 70, false).events).toEqual([]);
    const clear = transitions(ack.alarms, [], 80, false);
    expect([active, ack, clear].map((r) => r.events[0].type)).toEqual([
      "Active",
      "Acknowledged",
      "Cleared",
    ]);
    expect(
      transitions(clear.alarms, [key], 100, true).alarms[key].acknowledged,
    ).toBe(false);
  });
  it("maintains event order and actual drive tick counts", () => {
    let s = initial("lift", "brake");
    const events = [];
    for (let i = 0; i < 15; i++) {
      s = scan(s, i ? undefined : "Start");
      events.push(...s.events);
    }
    const times = events.map((e) => e.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(events[0].type).toBe("Scan");
    expect(events.some((e) => e.type === "Motion")).toBe(true);
    expect(s.watch["Drive.updates"]).toBe(80);
  });
  it("schedules a finite intermittent fault on exact scan boundaries", () => {
    const p = { ...settings("supply"), after: 2, on: 2, every: 4 };
    expect(Array.from({ length: 8 }, (_, n) => injected(p, n))).toEqual([
      null,
      null,
      "supply",
      "supply",
      null,
      null,
      "supply",
      "supply",
    ]);
    let s = config(initial("line"), p);
    const dc = [];
    for (let i = 0; i < 8; i++) {
      s = scan(s);
      dc.push(s.watch["DC.V"]);
    }
    expect(dc).toEqual([24, 24, 0, 0, 24, 24, 0, 0]);
  });
  it("keeps PLC scans running through a watchdog timeout", () => {
    const s = run(initial("line", "offline"), 14, "Start");
    expect(s.watch["Bus.Age_ms"]).toBeGreaterThan(180);
    expect(s.watch["I.Ready"]).toBe(false);
    expect(s.cycle).toBe(14);
    expect(s.alarms["Remote I/O | Cyclic data timeout"]).toBeTruthy();
  });
  it("requires correction, acknowledgement and a new explicit drive start", () => {
    let s = run(initial("screw", "feedback"), 30, "Start");
    expect(s.mode).toBe("Tripped");
    expect(update(s, { type: "Reset" }).mode).toBe("Tripped");
    s = update(s, { type: "Acknowledge" });
    expect(update(s, { type: "Reset" }).mode).toBe("Tripped");
    s = update(config(s, { fault: null }), { type: "Reset" });
    expect(s.mode).toBe("Idle");
    s = scan(s, "Start");
    expect(s.watch["I.Enabled"]).toBe(false);
    s = scan(s, "Enable");
    expect(s.watch["I.Referenced"]).toBe(false);
    s = run(s, 70, "Home");
    expect(s.watch["I.Referenced"]).toBe(true);
    expect(s.mode).toBe("Idle");
    expect(run(s, 200, "Start").passed).toBe(true);
  });
  it("propagates a local trip to moving peers and stops them", () => {
    const s = run(initial("gear", "trip"), 28, "Start");
    expect(s.watch.State).toBe("Stopping");
    expect(s.watch["Slave.Enabled"]).toBe(false);
    const end = run(s);
    expect(end.mode).toBe("Tripped");
    expect(Math.abs(Number(end.watch["Master.v"]))).toBeLessThan(0.01);
  });
  it("keeps retained transfer state only across the defective warm restart", () => {
    const s = run(initial("line"), 105, "Start");
    const warm = scan(config(s, { fault: "retained" }), "Warm start");
    expect(warm.watch["Q.Extend"]).toBe(true);
    expect(scan(s, "Warm start").watch["Q.Extend"]).toBe(false);
  });
});
describe("bounded snapshots, actions and recorder", () => {
  it.each(["line", "screw", "gantry"] as Asset[])(
    "restores and recomputes %s deterministically",
    (id) => {
      let h = session(id);
      h = apply(h, { type: "Scan", ms: 20, request: "Start" });
      for (let i = 0; i < 190 && !terminal(current(h)); i++) {
        if (i === 12)
          h = apply(h, {
            type: "Configure",
            changes: id === "line" ? { network: 40 } : { gain: 19 },
          });
        if (i === 14)
          h = apply(h, {
            type: "Configure",
            changes: {
              fault: id === "line" ? "skip" : id === "screw" ? "noise" : "bias",
            },
          });
        h = apply(h, { type: "Scan", ms: 20 });
      }
      const done = current(h),
        past = h.entries[12].state;
      let replay = seek(h, 12);
      expect(current(replay)).toBe(past);
      while (replay.cursor < h.cursor) replay = forward(replay);
      expect(current(replay)).toEqual(done);
      expect(h.entries[12].state).toBe(past);
      const branch = apply(seek(h, 12), { type: "Scan", ms: 5 });
      expect(branch.entries).toHaveLength(14);
      expect(current(branch).time).toBe(past.time + 5);
    },
  );
  it("records mixed channels, threshold crossings and CSV by simulation timestamp", () => {
    const data = [false, false, true, true, false].map((on, i) => ({
      time: i * 10,
      cycle: i,
      watch: { on, x: i * 0.5 },
    }));
    const { trigger, data: rows } = record(data, {
      keys: ["on", "x"],
      interval: 30,
      trigger: "on",
      level: 0.5,
      direction: "rising",
    });
    expect(trigger).toBe(20);
    expect(rows.map((r) => r.time)).toEqual([0, 20]);
    expect(csv(rows, ["on", "x"])).toContain("20,2,true,1");
    expect(
      record(data, {
        keys: ["x"],
        interval: 10,
        trigger: "on",
        level: 0.5,
        direction: "falling",
      }).trigger,
    ).toBe(40);
  });
  it("bounds storage, retaining a valid first restore point", () => {
    let h = session("line");
    for (let i = 0; i < capacity + 20; i++)
      h = apply(h, { type: "Scan", ms: 5 });
    expect(h.entries).toHaveLength(capacity);
    expect(current(seek(h, 0)).cycle).toBe(21);
    expect(current(forward(seek(h, 0)))).toEqual(h.entries[1].state);
  });
});

describe("fault boundaries", () => {
  it("distinguishes a live link with frozen content from a stopped publisher", () => {
    const frozen = run(initial("line", "freeze"), 110, "Start");
    const missing = run(initial("line", "missing"), 110, "Start");
    expect(frozen.watch["Bus.Valid"]).toBe(true);
    expect(frozen.watch["Field.B1"]).toBe(true);
    expect(frozen.watch["I.AtTransfer"]).toBe(false);
    expect(missing.watch["Bus.Valid"]).toBe(false);
    expect(missing.watch["Field.B1"]).toBe(false);
  });
  it("holds the timer independently of the scan clock", () => {
    const s = run(initial("line", "skip"), 260, "Start");
    expect(s.watch["PLC.TimerCalled"]).toBe(false);
    expect(s.watch["PLC.Exposure_ms"]).toBeGreaterThan(300);
    expect(s.watch["PLC.Timer_ms"]).toBe(0);
    if (s.plant.kind === "line") expect(s.plant.memory.elapsed).toBe(s.time);
  });
  it("time stamps deliveries on the drive grid inside a scan", () => {
    const s = scan(initial("screw"), "Start");
    expect(s.events.find((e) => e.text === "MC_Power delivered")?.at).toBe(2);
    expect(s.events.find((e) => e.type === "Control")?.at).toBe(20);
  });
  it("keeps duplicate invocation timestamps on the PLC clock", () => {
    const s = run(initial("line", "duplicate"), 110, "Start");
    expect(s.watch["PLC.Calls"]).toBe(2);
    if (s.plant.kind === "line") expect(s.plant.memory.elapsed).toBe(s.time);
  });
  it("stops a running group before accepting a new fixture", () => {
    const running = run(initial("xy"), 20, "Start");
    expect(update(running, { type: "Reset" }).mode).toBe("Automatic");
    const stopped = run(running, 80, "Stop");
    expect(stopped.mode).toBe("Complete");
    expect(stopped.passed).toBe(false);
    const reset = update(stopped, { type: "Reset" });
    expect(scan(reset).mode).toBe("Idle");
    expect(run(reset, 140, "Start").passed).toBe(true);
  });
});
it("ties replay actions to their original drive delivery, thermal state and sensor stream", () => {
  let h = session("belt", "noise");
  for (let n = 0; n < 40 && !terminal(current(h)); n++)
    h = apply(h, {
      type: "Scan",
      request: n === 0 ? "Start" : undefined,
      ms: 10,
    });
  const a = current(h);
  let redo = seek(h, 0);
  while (redo.cursor < h.cursor) redo = forward(redo);
  const b = current(redo);
  if (a.plant.kind !== "axis" || b.plant.kind !== "axis")
    throw Error("Wrong fixture");
  expect(a.plant.a.sensor.seed).not.toBe(123456);
  expect(b.plant.a.sensor).toEqual(a.plant.a.sensor);
  expect(b.plant.a.control).toEqual(a.plant.a.control);
  expect(b.plant.a.station.motor.profile).toEqual(
    a.plant.a.station.motor.profile,
  );
});

describe("registration at the output pulse", () => {
  it.each(["saw", "tracking"] as const)(
    "separates scan delay from return travel on %s",
    (id) => {
      const samples = (period: number) => {
        let s = initial(id);
        const rows: State[] = [];
        while (!terminal(s) && s.time < 4500) {
          s = scan(s, s.cycle === 0 ? "Start" : undefined, period);
          rows.push(s);
        }
        return rows;
      };
      const slow = samples(25);
      const pulse = slow.find((r) => r.watch["Q.Pulse"])!;
      expect(Math.abs(Number(pulse.watch["Pulse.error_mm"]))).toBeGreaterThan(
        2,
      );
      expect(pulse.watch["Group.error"]).toBeCloseTo(
        Number(pulse.watch["Pulse.error_mm"]) / 1000,
      );
      expect(pulse.alarms["Inspection | Registration failed"]).toBeTruthy();
      const returning = slow.find(
        (r) => r.watch.State === "Return" && !r.watch["Q.Pulse"],
      )!;
      expect(returning.watch["Group.error"]).toBe(0);
      expect(slow.at(-1)?.passed).toBe(false);
      expect(samples(5).at(-1)?.passed).toBe(true);
    },
  );
  it("does not accept a tripped group at the observation cutoff", () => {
    const s = run(
      config(initial("gear", "trip"), { after: 159 }),
      200,
      "Start",
    );
    expect(s.mode).toBe("Tripped");
    expect(s.passed).toBe(false);
  });
});

it("steps one recorded PLC scan across intervening configuration actions", () => {
  let h = session("line");
  h = apply(h, { type: "Scan", ms: 20, request: "Start" });
  h = apply(h, { type: "Configure", changes: { network: 45 } });
  h = apply(h, { type: "Scan", ms: 10 });
  expect(current(nextScan(seek(h, 1), 50))).toEqual(current(h));
});
it("does not bypass deceleration with a reset", () => {
  const moving = run(initial("gear"), 30, "Start");
  const stopping = scan(moving, "Stop");
  const refused = update(stopping, { type: "Reset" });
  expect(refused.mode).toBe("Stopping");
  expect(refused.plant).toBe(stopping.plant);
  expect(update(run(refused), { type: "Reset" }).mode).toBe("Idle");
});
