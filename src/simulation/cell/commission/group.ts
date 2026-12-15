import { configuration, type Machine } from "../group/config";
import { run, start, latest } from "../group/simulation";
import { cam } from "../group/coupling";
import { reading, type Context } from "./model";

export function newGroup(id: Machine) {
  const c = configuration(id);
  return { kind: "group" as const, c, g: start(c), peak: 0, latePeak: 0 };
}
export type GroupPlant = ReturnType<typeof newGroup>;
export function groupStep(old: GroupPlant, ctx: Context) {
  const { fault: f, settings: t, mode, request, ms } = ctx;
  const k = old.c.machine,
    c = configuration(k),
    b = c.axes[1],
    d = b.p.controls[0];
  c.manual = mode === "Manual" || (mode === "Stopping" && old.c.manual);
  c.jog = t.member;
  c.masterSpeed *= t.speed;
  d.kp = t.gain;
  d.currentLimit = t.limit;
  if (f === "imbalance") {
    b.external = -54;
    b.p.rig.load = 57;
  }
  if (f === "unequal") {
    d.kp = 3;
    d.kv = 10;
    d.aff = 0;
    d.vff = 0.45;
  }
  if (f === "bias") b.offset = 0.005;
  if (f === "gearRatio") c.ratio = 1.2;
  if (f === "sync") b.p.profile.speed = 1;
  if (f === "phase") c.phase = 1.2;
  if (f === "rise") {
    c.masterSpeed = 4;
    c.table[1].master = 0.45;
  }
  if (f === "contour") {
    d.aff = 0;
    d.vff = 0.25;
    d.kp = 5;
  }
  if (f === "weak") d.currentLimit = 0.15;
  if (f === "offset") c.offset = 0.025;
  if (f === "match") b.p.profile.speed = 0.06;
  if (f === "diameter") c.radiusScale = 1.3;
  if (f === "compensation") {
    c.compensate = false;
    c.tensionGain = 0;
    c.thickness = 0.006;
  }
  // A load-cell polarity error turns the trim into positive feedback.
  if (f === "unstable") {
    c.tensionGain = 1;
    c.tensionBias = Math.max(
      -20,
      Math.min(20, 2 * (c.tension - old.g.web.tension)),
    );
  }
  const active = ["Manual", "Automatic", "Stopping"].includes(mode);
  const before = old.g;
  const base = {
    ...before,
    axes: before.axes.map((s, i) => ({
      ...s,
      port: { ...s.port, offset: c.axes[i].offset },
    })),
  };
  const g = active
    ? run(base, c, 1, ms, {
        stop: request === "Stop",
        trip: f === "trip" && before.time >= 500 ? 1 : -1,
      })
    : before;
  const v = latest(g),
    [a, m] = v.axes;
  const expected =
    k === "gear"
      ? a.x * 1.5
      : k === "cam"
        ? cam(c.table, a.x, true, true).x
        : 0;
  const deviation =
    k === "gear" || k === "cam"
      ? m.x - expected
      : k === "web"
        ? g.web.tension - 6
        : k === "xy" || k === "xyz"
          ? g.deviation
          : g.sync;
  const peak = Math.max(old.peak, Math.abs(deviation));
  const latePeak =
    g.time >= 1400 ? Math.max(old.latePeak, Math.abs(deviation)) : old.latePeak;
  const next = { kind: "group" as const, c, g, peak, latePeak };
  const out = reading(next, {
    State: g.plc.step,
    "Group.error": deviation,
    "Group.peak": peak,
    "Group.latePeak": latePeak,
    "Speed.error": g.speedError,
    "I.Registered": g.registered,
    ...(["tracking", "saw"].includes(k)
      ? {
          "Pulse.error_mm": g.lastError * 1000,
          "Pulse.speed_m_s": g.lastSpeedError,
          "Latch.correction_mm": c.offset * 1000,
          "Carriage.limit_m_s": b.p.profile.speed,
        }
      : {}),
    "I.Detected": g.image.detected,
    "Q.Pulse": g.plc.action,
    "Q.Gripper": g.plc.grip,
    "Count.Missed": g.plc.missed,
    "Count.Pulses": g.plc.success,
    "Beam.N": g.force,
    "Web.N": g.web.tension,
    "Web.Radius_m": g.web.reels[1].radius,
    "Web.Estimate_m": g.web.reels[1].radius * c.radiusScale,
    "Gear.ratio": c.ratio,
    "Cam.phase": c.phase,
    "Master.speed": c.masterSpeed,
    "Drive.updates":
      g.axes[0].a.counts.current - before.axes[0].a.counts.current,
  });
  v.axes.forEach((s, i) => {
    const label = c.axes[i].name + ".";
    for (const [key, value] of Object.entries(s))
      out.watch[label + key] = value;
    out.watch[label + "Kp"] = c.axes[i].p.controls[0].kp;
    out.watch[label + "Load"] = c.axes[i].p.rig.load;
    out.watch[label + "Enabled"] = g.axes[i].a.station.motor.enabled;
    if (s.sat) out.issues.push(c.axes[i].name + " | Effort limited");
  });
  const tolerance =
    k === "web" ? 0.6 : k === "gear" || k === "cam" ? 0.06 : 0.002;
  if (
    g.time > (k === "web" || k === "gear" ? 950 : 0) &&
    Math.abs(deviation) > tolerance &&
    (!["tracking", "saw"].includes(k) ||
      (g.plc.step === "Match" && g.plc.age > 600))
  )
    out.issues.push("Group | Process deviation");
  if (g.plc.missed) out.issues.push("Registration | Window missed");
  if (g.registered < g.plc.success && (k === "tracking" || k === "saw"))
    out.issues.push("Inspection | Registration failed");
  if (g.plc.fault) out.issues.push("Group | " + g.plc.fault);
  const horizon =
    k === "web"
      ? 5500
      : k === "gear" || k === "cam"
        ? 3200
        : k === "saw" || k === "tracking"
          ? 4000
          : 7500;
  out.complete =
    g.plc.step === "Done" ||
    (mode === "Automatic" &&
      !g.plc.fault &&
      g.time >= horizon &&
      ["gear", "cam", "web", "saw", "tracking"].includes(k));
  out.halted = g.plc.step === "Stopped";
  out.failed = g.plc.step === "Fault" || (!out.complete && g.time > 8000);
  if (out.failed && !g.plc.fault) out.issues.push("Group | Sequence timeout");
  if (g.plc.action)
    out.events.push({ at: ctx.time, text: "Registration pulse" });
  return out;
}
