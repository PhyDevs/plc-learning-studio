import { describe, expect, it } from "vitest";
import { example, experiments } from "../../../content/cell/coordination";
import { tau, type Limits } from "../physics";
import { configuration, type Config } from "./config";
import { cam, camDemand, beam, correction, gear } from "./coupling";
import { core, full, roll, stock, web, windingTorque } from "./material";
import { path, rest, rotate, slew } from "./path";
import { run, start, latest, historyLimit } from "./simulation";

const simulate = (c: Config, ms = 2000) => run(start(c), c, ms / 20, 20);
const L: Limits = {
  speed: 0.35,
  acceleration: 1.6,
  deceleration: 1.6,
  jerk: 12,
  smooth: true,
};

describe("group path geometry and projected limits", () => {
  it("uses a single distance clock in the rotated work frame", () => {
    const [x, y] = rotate(0.3, 0.1, Math.PI / 2);
    expect(x).toBeCloseTo(-0.1);
    expect(y).toBeCloseTo(0.3);
    const p = path("line", [L, L], Math.PI / 2, 0.3, 0.1);
    expect(p.at(p.total)[0].x).toBeCloseTo(x);
    expect(p.finish[0]).toBe(p.finish[1]);
    const [a, b] = p.at(0.3);
    expect(a.v * 3).toBeCloseTo(-b.v);
    expect(p.deviation(a.x, b.x)).toBeCloseTo(0);
    expect(p.deviation(x * 2, y * 2)).toBeCloseTo(Math.hypot(x, y));
  });
  it("projects asymmetric accelerations and reaches both endpoints", () => {
    const slow = path("line", [
      L,
      { ...L, acceleration: 0.15, deceleration: 0.15 },
    ]);
    expect(slow.total).toBeGreaterThan(path("line", [L, L]).total);
    expect(slow.at(slow.total).map((s) => s.x)).toEqual([0.32, 0.14]);
    for (let i = 0; i < 100; i++)
      expect(
        Math.abs(slow.at((slow.total * i) / 100)[1].a),
      ).toBeLessThanOrEqual(0.150001);
  });
  it("bounds curvature acceleration and jerk through a complete circle", () => {
    const limits = [L, { ...L, speed: 0.1, jerk: 6 }];
    const p = path("circle", limits, 0.81);
    let old = p.at(0);
    const max = [0, 0],
      h = 0.001;
    for (let t = h; t < p.total; t += h) {
      const xy = p.at(t);
      for (let i = 0; i < 2; i++) {
        const s = xy[i],
          l = limits[i];
        max[i] = Math.max(
          max[i],
          Math.abs(s.v) / l.speed,
          Math.abs(s.a) / l.acceleration,
          Math.abs(s.a - old[i].a) / h / l.jerk,
        );
      }
      old = xy;
    }
    expect(Math.max(...max)).toBeLessThanOrEqual(1.00001);
    expect(p.deviation(old[0].x, old[1].x)).toBeCloseTo(0, 8);
    expect(p.at(p.total)[1].x).toBeCloseTo(0);
    expect(p.total).toBeGreaterThan(path("circle", [L, L]).total);
  });
  it("shows a real contour error even when independent endpoints agree", () => {
    const c = configuration("xy"),
      line = simulate(c);
    c.kind = "independent";
    const independent = simulate(c);
    expect(independent.path.finish[0]).toBeGreaterThan(
      independent.path.finish[1],
    );
    expect(independent.maxDeviation).toBeGreaterThan(0.04);
    expect(line.maxDeviation).toBeLessThan(0.001);
    expect(independent.deviation).toBeLessThan(0.001);
    expect(line.plc.step).toBe("Done");
  });
  it("limits online reversal, position catch-up and speed changes", () => {
    let p = rest(),
      worst = 0;
    for (let i = 0; i < 6000; i++) {
      const q = slew(
        p,
        {
          x: Math.cos(i * 0.003),
          v: 2 * Math.sin(i * 0.009),
          a: 50 * Math.cos(i),
        },
        L,
        i > 3500,
      );
      worst = Math.max(
        worst,
        Math.abs(q.v) / L.speed,
        Math.abs(q.a) / L.acceleration,
        Math.abs(q.a - p.a) / 0.001 / L.jerk,
      );
      p = q;
    }
    expect(worst).toBeLessThanOrEqual(1.000001);
  });
});
describe("encoder driven coupling", () => {
  it("scales every derivative but only offsets position", () => {
    expect(gear({ x: 1, v: 2, a: -3 }, -2, 0.25)).toEqual({
      x: -1.75,
      v: -4,
      a: 6,
    });
  });
  it("follows a negative ratio, releases and recovers absolute phase", () => {
    const c = configuration("gear");
    c.ratio = -1;
    let g = simulate(c);
    expect(g.axes[1].a.station.load.v).toBeCloseTo(-2, 1);
    c.coupled = false;
    g = run(g, c, 40, 20);
    expect(Math.abs(g.axes[1].a.station.load.v)).toBeLessThan(0.01);
    expect(Math.abs(g.sync)).toBeGreaterThan(1);
    c.coupled = true;
    g = run(g, c, 180, 20);
    expect(Math.abs(g.sync)).toBeLessThan(0.02);
  });
  it("retains angular debt in velocity mode after a speed change", () => {
    const c = configuration("gear");
    c.velocityOnly = true;
    c.ratio = 2;
    c.masterSpeed = 4;
    let g = simulate(c);
    c.masterSpeed = 1;
    g = run(g, c, 90, 20);
    expect(Math.abs(g.speedError)).toBeLessThan(0.05);
    expect(Math.abs(g.sync)).toBeGreaterThan(2);
  });
  const table = configuration("cam").table;
  it("handles negative wrapping, one-shot dwell and linear slope", () => {
    expect(cam(table, -0.5, false, true).phase).toBeCloseTo(tau - 0.5);
    expect(cam(table, tau + 0.1, false, false).slope).toBe(0);
    expect(cam(table, tau / 8, false, true).x).toBeCloseTo(0.4);
    expect(cam(table, tau / 8, false, true).slope).toBeCloseTo(0.8 / (tau / 4));
    expect(() => cam([table[0], table[0], table[4]], 0, true, true)).toThrow();
  });
  it("matches the chain rule against finite differences on a quintic rise", () => {
    const sample = (t: number) =>
      cam(table, 0.3 + 2 * t + 1.5 * t * t, true, true);
    const d = camDemand(sample(0), { x: 0.3, v: 2, a: 3 });
    const h = 0.0001;
    expect((sample(h).x - sample(-h).x) / (2 * h)).toBeCloseTo(d.v, 5);
    expect((sample(h).x - 2 * d.x + sample(-h).x) / h ** 2).toBeCloseTo(d.a, 4);
    expect(cam(table, tau / 4, true, true).curvature).toBeCloseTo(0, 10);
  });
  it("diverges from infeasible cam demands while limiting actual drive torque", () => {
    const c = configuration("cam"),
      nominal = simulate(c);
    c.masterSpeed = 4;
    c.table[1].master = tau / 8;
    const fast = simulate(c);
    expect(fast.peak).toBeGreaterThan(nominal.peak + 0.1);
    expect(
      Math.max(...fast.history.map((f) => Math.abs(f.axes[1].torque))),
    ).toBeLessThanOrEqual(1.200001);
  });
});
describe("gantry, process images and sequencing", () => {
  it("opposes skew with mechanical and electrical correction", () => {
    expect(beam(rest(0.001), rest(0), 8000)).toBe(-8);
    expect(correction(0.003, 40)).toBe(0.07);
    const c = configuration("gantry");
    c.axes[1].external = -42;
    c.axes[1].p.controls[0].kp = 9;
    c.correction = 0;
    const loose = simulate(c);
    c.correction = 42;
    const trimmed = simulate(c);
    expect(trimmed.peak).toBeLessThan(loose.peak);
    expect(trimmed.maxDeviation).toBeLessThan(loose.maxDeviation);
  });
  it("distinguishes true skew from biased readheads", () => {
    const c = configuration("gantry");
    c.axes[1].offset = 0.003;
    const g = simulate(c);
    expect(Math.abs(g.sync)).toBeGreaterThan(0.002);
    expect(Math.abs(g.deviation)).toBeLessThan(0.001);
  });
  it("waits for lift clearance, transfers with grip and releases at rest", () => {
    const c = configuration("xyz"),
      g = simulate(c, 4000);
    expect(
      g.history.find((f) => f.step === "Transfer")!.axes[2].x,
    ).toBeGreaterThan(0.08);
    expect(g.plc.success).toBe(1);
    expect(g.plc.grip).toBe(false);
    expect(g.axes[2].a.station.load.x).toBeCloseTo(0, 3);
    c.clearance = 0.13;
    expect(simulate(c, 4000).plc.lastCycle).toBeGreaterThan(g.plc.lastCycle);
  });
  it.each(["saw", "tracking"] as const)(
    "relatches successive %s registrations on a moving belt",
    (k) => {
      const g = simulate(configuration(k), 8000);
      expect(g.plc.success).toBe(2);
      expect(g.plc.missed).toBe(0);
      expect(g.registered).toBeGreaterThan(0);
    },
  );
  it("inhibits the cut when velocity matching is infeasible", () => {
    const c = configuration("saw");
    c.axes[1].p.profile.speed = 0.08;
    c.masterSpeed = 0.18;
    const g = simulate(c, 3000);
    expect(g.plc.success).toBe(0);
    expect(g.plc.missed).toBeGreaterThan(0);
  });
  it("stops peers after a trip and retains the fault", () => {
    const c = configuration("gear");
    let g = simulate(c, 600);
    g = run(g, c, 1, 20, { stop: false, trip: 1 });
    expect(g.plc.step).toBe("Stopping");
    expect(g.axes[0].a.station.load.v).toBeGreaterThan(1);
    g = run(g, c, 60, 20);
    expect(g.plc.step).toBe("Fault");
    expect(g.plc.fault).toContain("Slave");
    expect(Math.abs(g.axes[0].a.station.load.v)).toBeLessThan(0.01);
    expect(start(c).plc.fault).toBe("");
  });
  it("arbitrates a manual index without starting an XY path", () => {
    const c = configuration("xy");
    c.manual = true;
    const g = simulate(c);
    expect(g.axes[0].a.station.load.x).toBeCloseTo(0.03, 3);
    expect(g.axes[1].a.station.load.x).toBe(0);
  });
});
describe("roll geometry, tension and timebase", () => {
  it("conserves wound area and updates polar inertia", () => {
    const length = stock(0.002);
    expect(roll(length, 0.002, 0.04).radius).toBeCloseTo(full);
    const w = web(length * 0.6, 0.005, 0.002, [0.04, 0.04], [0, 0]);
    expect(w.reels[0].radius ** 2 + w.reels[1].radius ** 2).toBeCloseTo(
      full ** 2 + core ** 2,
      10,
    );
    expect(w.reels[1].inertia).toBeGreaterThan(w.reels[0].inertia);
    expect(w.tension).toBeCloseTo(6);
    expect(windingTorque(6, w.tension, 0.08, true, 0.2)).toBeCloseTo(0.48);
    expect(web(0, -0.01, 0.002, [0.04, 0.04], [0, 0]).tension).toBe(0);
  });
  it("maintains tension better with changing torque radius", () => {
    const c = configuration("web");
    c.thickness = 0.005;
    const on = simulate(c, 5000);
    c.compensate = false;
    const off = simulate(c, 5000);
    expect(on.web.tension).toBeCloseTo(6, 1);
    expect(off.web.tension).toBeLessThan(5.5);
    expect(Math.abs(on.sync)).toBeLessThan(0.002);
  });
  it("gives identical samples in one batch or many and leaves the input intact", () => {
    const c = configuration("gantry");
    c.axes[1].p.controls[0].delay = 4;
    const initial = start(c),
      a = run(initial, c, 40, 15);
    const b = run(run(initial, c, 17, 15), c, 23, 15);
    expect(a.history).toEqual(b.history);
    expect(a.axes).toEqual(b.axes);
    expect(initial.time).toBe(0);
    expect(initial.history.length).toBe(1);
    expect(a.axes[0].a.counts.plant).toBe(2400);
    expect(a.axes[1].a.counts.position).toBe(300);
  });
  it("keeps extreme drive and compliant loads finite, guards recording and rejects invalid settings", () => {
    const c = configuration("gantry");
    c.axes[1].p.rig.load = 65;
    c.axes[1].p.controls[0].delay = 15;
    c.stiffness = 25000;
    c.correction = 55;
    const first = start(c);
    first.history = Array(historyLimit).fill(first.history[0]);
    const g = run(first, c, 100, 20);
    expect(g.history).toHaveLength(historyLimit);
    expect(
      g.history.every((f) =>
        f.axes.every((a) => Number.isFinite(a.x + a.v + a.torque)),
      ),
    ).toBe(true);
    const s = run({ ...first, recording: false }, c, 20, 20);
    expect(s.history[historyLimit - 1].time).toBe(0);
    expect(latest(s).time).toBeGreaterThan(0);
    c.axes[0].p.profile.jerk = NaN;
    expect(() => start(c)).toThrow(RangeError);
  });
  it("starts every authored preset on the same drive engine", () => {
    experiments.forEach((_, i) => {
      const g = simulate(example(i), 40);
      expect(g.axes.every((b) => b.a.counts.current === 160)).toBe(true);
    });
  });
});

describe("changing process conditions", () => {
  it("uses a moving encoder latch across a belt speed change", () => {
    const c = configuration("tracking");
    let g = simulate(c, 900);
    const mark = g.plc.mark;
    expect(g.plc.step).toBe("Match");
    c.masterSpeed = 0.16;
    g = run(g, c, 35, 20);
    expect(g.plc.mark).toBe(mark);
    expect(g.axes[1].demand.x).toBeCloseTo(
      g.axes[0].a.sensor.measured.x - mark,
      3,
    );
    expect(g.axes[1].demand.v).toBeCloseTo(0.16, 2);
    expect(run(g, c, 60, 20).plc.success).toBe(1);
  });
  it("separates biased PLC acceptance from actual material alignment", () => {
    const c = configuration("tracking");
    c.offset = 0.02;
    const g = simulate(c, 4000);
    expect(g.plc.success).toBe(1);
    expect(g.registered).toBe(0);
    expect(g.lastError).toBeGreaterThan(0.01);
  });
  it("holds the last cam point in one-shot mode and respects phase", () => {
    const c = configuration("cam");
    c.periodic = false;
    c.phase = Math.PI / 4;
    const g = simulate(c, 4800);
    expect(g.phase).toBe(tau);
    expect(g.axes[1].demand.v).toBe(0);
    expect(Math.abs(g.sync)).toBeLessThan(0.01);
  });
  it("arbitrates an operator stop ahead of normal commands", () => {
    const c = configuration("xy");
    let g = simulate(c, 400);
    g = run(g, c, 60, 20, { stop: true, trip: -1 });
    expect(g.plc.step).toBe("Stopped");
    expect(g.axes[0].a.station.load.x).toBeLessThan(0.32);
    expect(g.axes.every((b) => Math.abs(b.a.station.load.v) < 0.01)).toBe(true);
  });
});

it.each(["gantry", "web"] as const)(
  "finishes a small manual index against the connected %s load",
  (k) => {
    const c = configuration(k);
    c.jog = 1;
    c.manual = true;
    const g = simulate(c);
    expect(g.plc.step).toBe("Done");
    const { motor, load } = g.axes[1].a.station;
    const target = k === "web" ? 0.05 : 0.002;
    expect(motor.reference.x).toBe(target);
    expect(Math.abs(motor.measured - target)).toBeLessThan(0.001);
    if (k === "gantry") {
      // The beam and opposing load deflect the belt despite encoder arrival.
      expect(load.x).toBeGreaterThan(0);
      expect(load.x).toBeLessThan(motor.measured);
      expect(g.force).toBeGreaterThan(0);
    } else expect(load.x).toBeCloseTo(target, 3);
  },
);
