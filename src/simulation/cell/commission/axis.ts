import { setup, tickMs } from "../drive/config";
import { channel, receive, fault, type Order } from "../drive/lifecycle";
import { stepChannel, cloneChannel } from "../drive/simulation";
import { preset, arcScale, type System } from "../systems";
import { transmission } from "../physics";
import { reading, type Context } from "./model";

function recipe(id: System) {
  const p = setup(id === "conveyor" ? preset(id, "servo") : preset(id));
  p.offset = p.homing === "switch" ? 0.025 / arcScale(p.rig) : 0;
  return p;
}
export function newAxis(id: System) {
  const p = recipe(id),
    a = channel(p, p.controls[0]);
  a.station.motor.enabled = a.station.motor.homed = false;
  a.station.motor.phase = "Disabled";
  return {
    kind: "axis" as const,
    p,
    a,
    mail: null as null | { due: number; order: Order },
    elapsed: 0,
    peak: 0,
    started: false,
    delivered: -1,
    observation: "Disabled",
    homeOnly: false,
    heatInjected: false,
  };
}
export type AxisPlant = ReturnType<typeof newAxis>;
export function axisStep(old: AxisPlant, ctx: Context) {
  const { fault: f, settings: t, ms, mode, time, request } = ctx;
  const p = recipe(old.p.rig.system),
    a = cloneChannel(old.a),
    m = a.station.motor;
  const r = p.rig,
    c = p.controls[0],
    k = arcScale(r),
    unit = r.rotary ? "rad" : "m";
  p.software = t.travel / k;
  c.kp = t.gain;
  c.currentLimit = t.limit;
  p.profile.speed *= t.speed;
  const baseTarget = 0.2 / k;
  if (f === "reverse") c.reversed = true;
  // Count pitch of the physical encoder versus counts assumed by the drive.
  const encoderCounts = r.counts;
  if (f === "counts") {
    r.counts /= 2;
    c.positionScale = 0.5;
  }
  if (f === "scaling") c.positionScale = 1.35;
  if (f === "ratio") c.gearSetting = r.ratio * 1.6;
  if (f === "lead") c.positionScale = 1.5;
  if (f === "brake") {
    p.brakeRelease = 480;
    c.brakeWait = 0;
  }
  if (f === "search") p.searchSpeed = 0.001 / k;
  if (f === "soft") p.software = 0.1 / k;
  if (f === "following") c.following = 0.00012 / k;
  if (f === "torque") r.torqueLimit *= 0.1;
  if (f === "current") c.currentLimit = 0.27;
  if (f === "ramp") {
    p.profile.acceleration = p.profile.deceleration = 18 / k;
    p.profile.jerk = 650 / k;
    p.profile.speed = 0.45 / k;
  }
  if (f === "gains") {
    c.kp = 180;
    c.kv = 18;
  }
  if (f === "resonance") {
    r.stiffness = 3000;
    r.dampingRatio = 0.003;
    c.encoder = "load";
  }
  if (f === "lash") r.backlash = 0.018;
  if (f === "drag") r.friction *= 35;
  if (f === "mass") r.load *= 12;
  if (f === "noise") c.noise = 90;
  if (f === "latency") p.communication = 450;
  const auto = mode === "Automatic",
    manual = mode === "Manual",
    stopping = mode === "Stopping";
  const elapsed = auto || manual ? old.elapsed + ms : old.elapsed;
  let { started, delivered, mail, peak, homeOnly, heatInjected } = old;
  if (f === "heat" && !heatInjected) {
    a.control.heat = 1.18;
    heatInjected = true;
  }
  if (f !== "heat") heatInjected = false;
  const events: { at: number; text: string }[] = [];
  function send(command: Order["command"]) {
    mail = {
      due: time + p.communication,
      order: {
        command,
        target: manual ? 0.035 / k : baseTarget,
        speed: p.profile.speed,
      },
    };
    events.push({ at: time, text: command + " queued" });
  }
  if (request === "Enable" && !m.enabled) send("MC_Power");
  if (request === "Home" && m.enabled) {
    homeOnly = true;
    send("MC_Home");
  }
  if (stopping && request === "Stop") {
    mail = null;
    if (m.enabled) send("MC_Stop");
  } else if (!mail && !m.fault) {
    if (auto && !m.enabled && f !== "disabled") send("MC_Power");
    else if (auto && m.enabled && !m.homed && !m.profile) send("MC_Home");
    else if (
      (auto || manual) &&
      m.homed &&
      !m.profile &&
      !started &&
      !homeOnly
    ) {
      started = true;
      send(manual ? "MC_MoveRelative" : "MC_MoveAbsolute");
    }
  }
  const obstruction = f === "jam",
    switchMissing = f === "switch",
    reverseMotor = f === "rotation";
  const prior = a.counts.current;
  let saturation = false;
  for (let now = time; now < time + ms; now += tickMs) {
    if (mail && now >= mail.due) {
      const o = mail.order;
      if (o.command === "MC_Power" && f === "disabled")
        m.notice = "Enable permissive open";
      else receive(a, p, c, o, now, f === "feedback");
      delivered = now;
      events.push({ at: now, text: o.command + " delivered" });
      mail = null;
    }
    if (m.enabled && f === "travel" && Math.abs(a.station.load.x) * k >= 0.13)
      fault(a, now, "Hardware travel limit");
    if (m.enabled && f === "disabled") fault(a, now, "Enable lost");
    if (m.enabled && f === "heat" && a.control.heat >= 1.1)
      fault(a, now, "Thermal trip");
    if (f === "regen" && a.station.generated > 0.004)
      fault(a, now, "Absorption budget exceeded");
    if (m.command === "MC_Home" && m.profile && now - a.startAt > 1600)
      fault(a, now, "Reference timeout");
    stepChannel(a, p, r, c, now, 0, f === "feedback", undefined, {
      obstruction,
      switchMissing,
      reverseMotor,
    });
    peak = Math.max(peak, Math.abs(m.error));
    saturation ||= a.control.saturated;
  }
  const s = a.station;
  const observation = m.fault ? "Trip" : m.phase;
  const next = {
    kind: "axis" as const,
    p,
    a,
    mail,
    peak,
    started,
    delivered,
    elapsed,
    observation,
    homeOnly,
    heatInjected,
  };
  const out = reading(next, {
    State: observation,
    "Q.Command": mail?.order.command ?? m.command ?? "None",
    "I.Enabled": m.enabled,
    "I.Referenced": m.homed,
    "I.HardwareLimit": f === "travel" && Math.abs(a.station.load.x) * k >= 0.13,
    "I.Switch": !switchMissing && s.load.x >= 0.025 / k,
    "I.Ready": m.enabled && !m.fault,
    "I.EncoderValid": f !== "feedback",
    Reference: m.reference.x,
    Encoder: m.measured,
    Position: s.load.x,
    Velocity: s.load.v,
    "Target speed": m.reference.v,
    "Motor position": m.x,
    Following: m.error,
    "Peak error": peak,
    "Current.A": a.control.current,
    Effort: m.torque,
    "Requested effort": a.control.unlimited,
    Saturated: saturation,
    Heat: a.control.heat,
    "Regenerated.J": s.generated,
    "Brake.ms": s.brakeMs,
    Units: unit,
    Load: r.load,
    "Gear.actual": r.ratio,
    "Gear.set": c.gearSetting,
    "Input.scale": c.positionScale,
    "Counts.actual": r.counts,
    "Counts.set": encoderCounts,
    ...(r.geometry === "screw"
      ? {
          "Lead.mm": r.lead * 1000,
          "Lead.set_mm": r.lead * 1000 * (f === "lead" ? 1.5 : 1),
        }
      : {}),
    "Feedback.sign": c.reversed ? -1 : 1,
    "Servo.Kp": c.kp,
    "Speed.limit": p.profile.speed,
    "Soft.limit": p.software,
    "Current.limit_A": c.currentLimit,
    Inertia: transmission(r).inertia,
    "Bus.Delay_ms": p.communication,
    "Drive.updates": a.counts.current - prior,
    "Bus.Delivery_ms": delivered,
    "Command.status": m.notice || m.phase,
  });
  out.events = events;
  if (m.fault) out.issues.push("Drive | " + m.fault);
  if (saturation) out.issues.push("Power stage | Effort limited");
  if (auto && !m.enabled && !m.fault && elapsed > 250)
    out.issues.push("Axis | Enable not confirmed");
  if (Math.abs(m.error) * k > 0.005)
    out.issues.push("Servo | Following deviation");
  if (r.system === "lift" && s.brakeMs > 0 && Math.abs(m.reference.v) > 0.001)
    out.issues.push("Brake | Motion request during hold");
  if (mail && mail.due - time > 100)
    out.issues.push("Fieldbus | Delivery outside budget");
  if (auto && elapsed > 5500) out.issues.push("Axis | Cycle timeout");
  out.complete =
    (auto || manual) && (started || homeOnly) && !mail && m.phase === "Done";
  if (auto && out.complete && Math.abs(s.load.x - baseTarget) * k > 0.002)
    out.issues.push("Gauge | Endpoint outside tolerance");
  out.failed = !!m.fault || (auto && elapsed > 5500);
  out.halted =
    stopping && !mail && !m.profile && Math.abs(s.load.v) * k < 0.005;
  return out;
}
