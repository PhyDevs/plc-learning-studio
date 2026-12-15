import { type Command, hardwareLimit } from "../motion";
import { arcScale, fixture } from "../systems";
import { tau, transmission } from "../physics";
import { loops } from "./loops";
import { sensor } from "./feedback";
import { replan, trajectory } from "./trajectory";
import { native, type Controller, type Setup } from "./config";

export interface Order {
  command: Command;
  target: number;
  speed: number;
}
type Search = "clear" | "seek" | "index" | "stop" | "idle";
export function channel(p: Setup, c: Controller) {
  const station = fixture(p.rig);
  return {
    station,
    control: loops(),
    sensor: sensor(p.rig, c, station.motor, station.load),
    jerk: 0,
    pathStart: 0,
    pathDone: false,
    goal: 0 as number | null,
    offset: 0,
    search: "idle" as Search,
    mark: 0,
    brakeUntil: 0,
    applyUntil: 0,
    startAt: 0,
    energy: 0,
    elapsedForce: 0,
    effortSum: 0,
    rest: 0,
    events: [] as string[],
    counts: { motion: 0, position: 0, velocity: 0, current: 0, plant: 0 },
  };
}
export type Channel = ReturnType<typeof channel>;
export function record(a: Channel, t: number, message: string) {
  a.events = [...a.events.slice(-11), t + " ms · " + message];
}
export function fault(a: Channel, t: number, reason: string) {
  const m = a.station.motor;
  if (m.fault) return;
  m.fault = reason;
  m.phase = "Error";
  m.enabled = false;
  m.homed = false;
  m.profile = null;
  m.v = m.a = m.torque = 0;
  a.station.load.v = a.station.load.a = 0;
  a.elapsedForce = 0;
  a.effortSum = 0;
  a.control.current = 0;
  a.control.currentTarget = 0;
  a.station.power = 0;
  a.station.brakeMs = -1;
  a.applyUntil = 0;
  a.search = "idle";
  a.goal = null;
  record(a, t, reason + " · ideal trip hold");
}
const switchPoint = (p: Setup) => 0.025 / arcScale(p.rig);
function marker(a: Channel, p: Setup) {
  const pitch =
    p.rig.geometry === "linear" ? 0.02 : transmission(p.rig).scale * tau;
  return Math.floor((p.direction * a.station.motor.x) / pitch);
}
function begin(
  a: Channel,
  p: Setup,
  t: number,
  goal: number | null,
  speed: number,
) {
  const m = a.station.motor;
  m.profile = replan(m.reference, goal, { ...p.profile, speed });
  a.goal = goal === null && speed === 0 ? m.profile.end.x : goal;
  a.pathStart = t;
  a.pathDone = false;
  a.rest = 0;
  m.phase = "Busy";
  m.ticks = 0;
}
function search(a: Channel, p: Setup, t: number, phase: Search) {
  a.search = phase;
  begin(
    a,
    p,
    t,
    null,
    phase === "stop"
      ? 0
      : p.direction * p.searchSpeed * (phase === "clear" ? -1 : 1),
  );
  record(a, t, "Datum · " + phase);
}
export function receive(
  a: Channel,
  p: Setup,
  c: Controller,
  order: Order,
  t: number,
  lost: boolean,
) {
  const { command, target, speed } = order;
  const m = a.station.motor;
  const lift = p.rig.system === "lift";
  const absolute = p.rig.feedback === "absolute" && !c.singleTurn;
  const reject = (why: string) => {
    m.notice = why;
    record(a, t, why);
  };
  m.notice = "";
  if (command === "MC_Reset") {
    if (lost) return reject("Restore encoder first");
    if (!m.fault) return reject("No fault latched");
    m.fault = "";
    m.command = command;
    m.phase = "Disabled";
    a.station.brakeMs = lift ? -1 : 0;
    record(a, t, "Acknowledged · enable again");
    return;
  }
  if (m.fault) return reject("Acknowledge the fault first");
  if (command === "MC_Power") {
    if (a.applyUntil > t) return reject("Waiting for brake engagement");
    if (m.enabled && (m.profile || Math.abs(m.v) * arcScale(p.rig) > 0.003))
      return reject("Stop before removing power");
    m.enabled = !m.enabled;
    m.command = command;
    m.phase = m.enabled ? "Ready" : "Disabled";
    m.homed = absolute && m.enabled;
    m.reference = { x: m.x, v: 0, a: 0 };
    a.goal = null;
    a.jerk = 0;
    a.control = { ...loops(), heat: a.control.heat };
    m.torque = 0;
    a.sensor = sensor(p.rig, c, m, a.station.load);
    if (!m.enabled && lift && a.station.brakeMs === 0)
      a.applyUntil = t + p.brakeApply;
    if (!m.enabled && lift && !p.brakeApply) a.station.brakeMs = -1;
    record(a, t, m.enabled ? "Power on" : "Power off");
    return;
  }
  if (!m.enabled) return reject("Enable first");
  if (
    command === "MC_Home" &&
    c.mode === "effort" &&
    !native(p.rig) &&
    p.homing !== "absolute"
  )
    return reject("Use a trajectory mode for a moving datum search");
  if (command !== "MC_Home" && command !== "MC_Stop" && !m.homed)
    return reject("Home first");
  if (command === "MC_Home" && m.profile) return reject("Stop before homing");
  if (command === "MC_Stop" && a.station.brakeMs > 0) {
    m.profile = null;
    m.phase = "Done";
    m.command = command;
    a.station.brakeMs = -1;
    a.search = "idle";
    a.goal = null;
    record(a, t, "Stop · release cancelled");
    return;
  }
  if (command === "MC_Home" && p.homing === "absolute") {
    if (!absolute) return reject("Select calibrated absolute feedback");
    a.offset = p.offset;
    m.homed = true;
    m.phase = "Done";
    m.command = command;
    record(a, t, "Absolute datum restored");
    return;
  }
  const timed = m.profile && t >= a.startAt;
  if (timed)
    m.reference = trajectory(m.profile!, Math.max(0, (t - a.pathStart) / 1000));
  if (m.profile) record(a, t, m.command + " interrupted");
  m.command = command;
  a.search = "idle";
  if (lift && a.station.brakeMs < 0) {
    a.brakeUntil = t + p.brakeRelease;
    a.station.brakeMs = p.brakeRelease;
    record(a, t, "Release requested");
  }
  a.startAt = lift && a.station.brakeMs > 0 ? t + c.brakeWait : t;
  if (command === "MC_Home") {
    m.homed = false;
    a.offset = 0;
    search(
      a,
      p,
      a.startAt,
      p.direction * a.station.load.x >= switchPoint(p) ? "clear" : "seek",
    );
  } else if (command === "MC_Stop") {
    begin(a, p, t, null, 0);
  } else if (command === "MC_MoveVelocity") {
    begin(a, p, a.startAt, null, speed);
  } else {
    const goal =
      command === "MC_MoveRelative" ? m.measured + target : target - a.offset;
    if (Math.abs(goal + a.offset) > p.software)
      return fault(a, t, "Software target limit");
    begin(a, p, a.startAt, goal, Math.abs(speed));
  }
  record(a, t, command + " · accepted");
}
export function motion(a: Channel, p: Setup, t: number, switchMissing = false) {
  const m = a.station.motor;
  a.counts.motion++;
  if (!m.profile || t < a.startAt) return;
  const time = (t - a.pathStart) / 1000;
  const ref = trajectory(m.profile, time);
  m.reference = ref;
  a.jerk = ref.jerk;
  m.ticks++;
  a.pathDone = time >= m.profile.total;
  const x = p.direction * a.station.load.x;
  if (a.search === "clear" && x < switchPoint(p) - 0.002 / arcScale(p.rig))
    search(a, p, t, "seek");
  else if (a.search === "seek" && !switchMissing && x >= switchPoint(p)) {
    if (p.homing === "index") {
      a.mark = marker(a, p);
      a.search = "index";
      record(a, t, "Switch · wait for index");
    } else capture(a, p, t);
  } else if (a.search === "index" && marker(a, p) > a.mark) capture(a, p, t);
}
function capture(a: Channel, p: Setup, t: number) {
  a.offset = p.offset - a.sensor.measured.x;
  record(a, t, "Latched encoder at " + a.sensor.measured.x.toFixed(5));
  search(a, p, t, "stop");
}
export function supervise(
  a: Channel,
  p: Setup,
  c: Controller,
  t: number,
  continuous = false,
) {
  const m = a.station.motor,
    k = arcScale(p.rig);
  if (!m.enabled) return;
  if (
    !continuous &&
    Math.max(Math.abs(m.x), Math.abs(a.station.load.x)) >= hardwareLimit(p.rig)
  )
    return fault(a, t, "Hardware travel limit");
  if (
    m.homed &&
    m.profile &&
    Math.abs(m.measured + a.offset) > p.software + 0.0001 / k
  )
    return fault(a, t, "Software travel limit");
  if (
    !(continuous && c.mode === "velocity") &&
    !native(p.rig) &&
    Math.abs(m.error) > c.following
  )
    return fault(a, t, "Following error");
  if (!m.profile || !a.pathDone) return;
  if (a.goal === null) {
    m.phase =
      Math.abs(m.v - m.reference.v) * k < 0.003 ? "In velocity" : "Busy";
    return;
  }
  const held = Math.abs(m.v) * k < 0.0025;
  const aligned = Math.abs(m.error) * k < 0.0006;
  const positionCheck = c.mode === "cascade" && !native(p.rig);
  a.rest = held && (aligned || !positionCheck) ? a.rest + c.velocityMs : 0;
  if (a.rest >= 30) {
    if (a.search === "stop") {
      m.homed = true;
      a.search = "idle";
    }
    m.phase = "Done";
    m.profile = null;
    a.jerk = 0;
    record(a, t, m.command + " · done");
  }
}
