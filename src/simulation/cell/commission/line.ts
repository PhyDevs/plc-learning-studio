import {
  automatic,
  earlyInspection,
  unservicedInspection,
} from "../controller";
import { image, evolve, initialPlant, nominal } from "../plant";
import { off, type InputImage } from "../io";
import { pressureFromRaw, regulated } from "../equipment";
import { pistonArea } from "../physics";
import { createRuntime, type Runtime } from "../../runtime";
import { command } from "../../axopen/diagnostics";
import { sequence } from "../../axopen/sequence";
import { reading, type Context } from "./model";

const task = createRuntime(command(true)),
  sequencer = createRuntime(sequence(false));
const compact = (r: Runtime) => ({ ...r, history: r.history.slice(-1) });
export function newLine() {
  const cell = initialPlant();
  return {
    kind: "line" as const,
    cell,
    settings: nominal,
    memory: automatic.initial(),
    task: task.initial(),
    seq: sequencer.initial(),
    packet: image(cell, nominal),
    latched: image(cell, nominal),
    updated: -1,
    transport: [] as { due: number; frame: InputImage }[],
    q: off,
    physical: off,
    moving: 0,
    waiting: 0,
    elapsed: 0,
    exposed: 0,
    previous: false,
    starts: 0,
    step: "Idle",
    timer: 0,
  };
}
export type Line = ReturnType<typeof newLine>;

export function lineStep(old: Line, ctx: Context) {
  const { ms, fault: f, settings: t, mode, time } = ctx;
  const auto = mode === "Automatic",
    manual = mode === "Manual",
    running = auto || manual;
  const p = {
    ...nominal,
    supplyOn: f !== "supply",
    permit: f !== "protection",
    strokeLimit: f === "stopper" ? 0.117 : undefined,
    air: {
      ...nominal.air,
      supply: f === "lowAir" ? 90000 : 600000,
      setpoint: t.air,
      flow: f === "restrict" ? 0.000055 : t.flow,
      resistance: f === "weight" ? 475 : 110,
    },
  };
  const cell = old.cell,
    raw = image(cell, p),
    supply = p.supplyOn ? 24 : 0;
  const field = raw.di.AtTransfer;
  // A sourcing sensor into a sinking input. An open circuit is pulled low.
  const asserted = f === "nc" ? !field : field;
  const sensorV = asserted && f !== "disconnected" && f !== "npn" ? supply : 0;
  const terminalV = f === "wire" ? 0 : sensorV;
  const moduleBit = terminalV >= 15;
  const mapped =
    f === "map" ? raw.di.GateOut : f === "polarity" ? !moduleBit : moduleBit;
  const frame: InputImage = {
    di: {
      ...raw.di,
      AtTransfer: mapped,
      OutLimit: f === "noEnd" ? false : f === "stuck" ? true : raw.di.OutLimit,
    },
    ai: raw.ai,
  };
  if (f === "exchange")
    [frame.di.InLimit, frame.di.OutLimit] = [
      frame.di.OutLimit,
      frame.di.InLimit,
    ];
  const lost =
    f === "offline" ||
    f === "missing" ||
    (f === "dropout" && time % 900 >= 440);
  const transport = old.transport.slice();
  if (
    !lost &&
    (old.updated < 0 || time - old.updated >= t.network) &&
    !transport.length
  )
    transport.push({
      due: time + (f === "delayed" ? 360 : 0),
      frame: f === "freeze" ? old.packet : frame,
    });
  let packet = old.packet,
    updated = old.updated;
  if (transport.length && transport[0].due <= time) {
    packet = transport.shift()!.frame;
    updated = time;
  }
  const age = time - (updated < 0 ? 0 : updated),
    valid = updated >= 0 && age <= 180 && f !== "offline";
  const pressure =
    pressureFromRaw(packet.ai.PressureRaw) * (f === "scale" ? 0.2 : 1);
  const di = { ...packet.di, Ready: packet.di.Ready && valid, ...t.force };
  if (f === "stale") di.AtTransfer = old.latched.di.AtTransfer;
  const latched = { di, ai: packet.ai };
  let memory = old.memory;
  const first = running && old.elapsed === 0;
  if (ctx.request === "Warm start" || first) {
    const previous = Number(memory.memory.values.Step);
    memory = automatic.initial();
    const step = f === "retained" ? previous : f === "startup" ? 5 : 0;
    memory = {
      ...memory,
      memory: { values: { ...memory.memory.values, Step: step } },
    };
  }
  const before = Number(memory.memory.values.Step);
  const panel = { run: running, manual, jog: { ...off, [t.jog]: true } };
  const plc =
    f === "timer"
      ? earlyInspection
      : f === "skip"
        ? unservicedInspection
        : automatic;
  const result = plc.scan(memory, latched, panel, ms);
  const q = { ...result.outputs };
  memory = compact(result.memory);
  if (f === "duplicate" && auto && before === 1)
    memory = compact(
      automatic.scan(
        { ...memory, elapsed: memory.elapsed - ms },
        latched,
        panel,
        ms,
      ).memory,
    );
  const ax = compact(
    task.step(old.task, {
      duration: ms,
      changes: { Invoke: running, SkipExecute: f === "task", Confirmed: false },
    }),
  );
  const seq = compact(
    sequencer.step(old.seq, {
      duration: ms,
      changes: {
        Invoke: running,
        MoveNext: di.AtTransfer,
        SkipSecond: f === "sequence",
      },
    }),
  );
  const calls = memory.cycle - (first ? 0 : old.memory.cycle);
  let step = Number(memory.memory.values.Step);
  if (auto && di.Ready) {
    if (f === "edge" && before === 0)
      step = old.previous && !di.AtTransfer ? 1 : 0;
    if (f === "state" && before === 1) step = 4;
    if (f === "order" && before === 1) {
      // A late housekeeping write clears the request after publication logic.
      q.Extend = false;
    }
    if (f === "interlock" && before === 0) q.Extend = true;
    if (f === "arbitration" && before === 1)
      q.Extend = panel.manual && panel.jog.Extend;
    if (f === "conflict" && before === 1) q.Extend = false;
    if (!ax.memory.values.Work || (!seq.memory.values.Gate2 && before === 1))
      q.Extend = false;
    if (pressure < 150000) q.Extend = false;
    memory = {
      ...memory,
      memory: {
        ...memory.memory,
        values: { ...memory.memory.values, Step: step },
      },
    };
  }
  const physical = {
    ...q,
    Infeed: q.Infeed || f === "relay",
    Extend:
      f === "blocked"
        ? false
        : f === "ports"
          ? !q.Extend
          : f === "extended"
            ? true
            : q.Extend,
  };
  const chamber =
    f === "leak" && physical.Extend
      ? Math.min(85000, regulated(p.air))
      : regulated(p.air);
  const actual = evolve(
    cell,
    physical,
    { ...p, air: { ...p.air, setpoint: chamber } },
    ms,
  );
  const moving = q.Extend ? old.moving + ms : 0;
  const waiting = step === before && running ? old.waiting + ms : 0;
  const elapsed = running ? old.elapsed + ms : old.elapsed;
  const exposed = q.Inspect ? old.exposed + ms : old.exposed;
  const starts = old.starts + Number(q.Extend && !old.q.Extend);
  const timer = Number(memory.memory.values.ET_ms);
  const label =
    ["Feed", "Transfer", "Retract", "Index", "Inspect", "Route", "Reload"][
      step
    ] ?? "Invalid";
  const next = {
    kind: "line" as const,
    cell: actual,
    settings: p,
    memory,
    task: ax,
    seq,
    packet,
    updated,
    transport,
    latched,
    q,
    physical,
    moving,
    waiting,
    elapsed,
    exposed,
    previous: di.AtTransfer,
    starts,
    step: label,
    timer,
  };
  const out = reading(next, {
    State: manual ? "Manual" : label,
    "PLC.Step": step,
    "PLC.Calls": calls,
    "PLC.Timer_ms": timer,
    "PLC.TimerPT_ms": f === "timer" ? 40 : 300,
    "PLC.TimerCalled": f !== "skip" || before !== 4,
    "PLC.Exposure_ms": exposed,
    "DC.V": supply,
    "Field.B1": field,
    "Sensor.V": sensorV,
    "Terminal.V": terminalV,
    "Module.DI0": moduleBit,
    "Bus.Age_ms": age,
    "Bus.Delivered": updated === time,
    "Bus.Valid": valid,
    "Bus.Device": f !== "offline",
    "Bus.Update_ms": t.network,
    "I.PressureRaw": packet.ai.PressureRaw,
    "I.Pressure_kPa": pressure / 1000,
    "Valve.Extend": physical.Extend && p.supplyOn && p.permit,
    "Contact.K1": physical.Infeed && p.supplyOn && p.permit,
    "Supply.kPa": regulated(p.air) / 1000,
    "Chamber.kPa": chamber / 1000,
    "Piston.N": chamber * pistonArea(p.air.bore) * (physical.Extend ? 1 : 0.84),
    "Load.N": p.air.resistance,
    "Stroke.m": actual.stroke,
    "Stroke.Time_ms": moving,
    "Belt.m_s": actual.first.speed,
    "Part.x": actual.part?.x ?? 0,
    "Part.y": actual.part?.y ?? 0,
    Accepted: actual.passed,
    Rejected: actual.rejected,
    "Task.Status": ax.memory.values.Status,
    "Task.ExecuteAt": ax.memory.values.ExecuteAt,
    "Sequence.Gate2": seq.memory.values.Gate2,
    "Sequence.Order": seq.memory.values.CurrentOrder,
    "Request.ManualWriter": f === "arbitration" && auto && before === 1,
    "Request.Extend": auto && before === 1,
    "Request.Retract": auto && before === 1 && f === "conflict",
    "Task.Work": ax.memory.values.Work,
    "Edge.Pulse":
      f === "edge"
        ? old.previous && !di.AtTransfer
        : !old.previous && di.AtTransfer,
  });
  for (const [key, value] of Object.entries(di)) out.watch["I." + key] = value;
  for (const [key, value] of Object.entries(q)) out.watch["Q." + key] = value;
  if (!supply) out.issues.push("Cabinet | Control potential absent");
  if (!p.permit) out.issues.push("K1 | Run permit absent");
  if (age > 180) out.issues.push("Remote I/O | Cyclic data timeout");
  if (pressure < 150000) out.issues.push("Air | Pressure permissive open");
  if (di.InLimit && di.OutLimit)
    out.issues.push("Cylinder | Incompatible end signals");
  if (auto && q.Extend && !di.AtTransfer && before === 0)
    out.issues.push("Transfer | Extension outside station");
  if (calls > 1) out.issues.push("PLC | Multiple updates per scan");
  if (moving > (f === "timeout" ? 200 : 1000) && !di.OutLimit)
    out.issues.push("Cylinder | End feedback timeout");
  if (before === 5 && exposed < 300 && auto)
    out.issues.push("Camera | Exposure incomplete");
  if (auto && waiting > 2700) out.issues.push("PLC | Step watchdog expired");
  if (actual.axis.fault) out.issues.push("Stage | " + actual.axis.fault);
  if (auto && !q.Infeed && physical.Infeed)
    out.issues.push("K1 | Output disagreement");
  if (auto && elapsed > 150 && step === 0 && actual.stroke > 0.005)
    out.issues.push("Cylinder | Unexpected travel");
  out.complete = auto && actual.passed + actual.rejected > 0;
  out.halted =
    mode === "Stopping" &&
    Math.abs(actual.first.speed) + Math.abs(actual.second.speed) < 0.002 &&
    !actual.axis.profile &&
    actual.stroke < 0.001;
  out.failed =
    auto &&
    (waiting > 2700 ||
      elapsed > 12000 ||
      !!actual.axis.fault ||
      (moving > (f === "timeout" ? 200 : 1000) && !di.OutLimit));
  if (q.Inspect && !old.q.Inspect)
    out.events.push({ at: time, text: "Exposure started" });
  return out;
}
