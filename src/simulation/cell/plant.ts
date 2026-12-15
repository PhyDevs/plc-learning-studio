import {
  analogue,
  belt,
  doubleActing,
  proximity,
  regulated,
  singleActing,
  standardAir,
  stopped,
  type Air,
  type Conveyor,
} from "./equipment";
import {
  advanceAxis,
  defaults,
  initialAxis,
  request,
  type Axis,
} from "./motion";
import type { InputImage, Outputs } from "./io";
export interface Settings {
  air: Air;
  frequency: number;
  supplyOn: boolean;
  permit: boolean;
  beltJam: boolean;
  stageJam: boolean;
  blind: boolean;
  strokeLimit?: number;
}
export const nominal: Settings = {
  air: standardAir,
  frequency: 42,
  supplyOn: true,
  permit: true,
  beltJam: false,
  stageJam: false,
  blind: false,
};
export interface Part {
  id: number;
  x: number;
  y: number;
  bad: boolean;
  diverted: boolean;
}
export interface Plant {
  first: Conveyor;
  second: Conveyor;
  stroke: number;
  gate: number;
  axis: Axis;
  exposure: boolean;
  part: Part | null;
  passed: number;
  rejected: number;
  errors: number;
}
const part = (id: number): Part => ({
  id,
  x: 0.05,
  y: 0,
  bad: id % 3 === 0,
  diverted: false,
});
export function initialPlant(): Plant {
  return {
    first: stopped(),
    second: stopped(),
    stroke: 0,
    gate: 0,
    exposure: false,
    axis: initialAxis(0, true),
    part: part(1),
    passed: 0,
    rejected: 0,
    errors: 0,
  };
}
export const stageTuning = defaults();
export function image(s: Plant, p: Settings): InputImage {
  const w = s.part;
  const camera = !!w && proximity(w.x, 1.65) && w.y === 0.3;
  const aligned =
    proximity(s.axis.measured, 0.3, 0.00025) && Math.abs(s.axis.v) < 0.002;
  return {
    di: {
      Ready: p.supplyOn && p.permit && !s.axis.fault,
      Present: !!w,
      AtTransfer: !!w && w.x === 1 && w.y === 0,
      OutLimit: proximity(s.stroke, 0.3),
      InLimit: proximity(s.stroke, 0),
      Transferred: !!w && w.y === 0.3,
      AtCamera: camera && !p.blind,
      InPosition: aligned,
      Defect: s.exposure && camera && aligned && !!w?.bad,
      GateOut: proximity(s.gate, 0.05),
      StageFault: !!s.axis.fault,
    },
    ai: {
      PressureRaw: analogue(regulated(p.air), 800000),
      Axis_m: s.axis.measured,
      Belt_m_s: s.second.speed,
      Stroke_m: s.stroke,
    },
  };
}

// Integrate held outputs, never inspect a controller step or a UI event.
export function evolve(
  previous: Plant,
  q: Outputs,
  p: Settings,
  ms: number,
): Plant {
  const s = { ...previous, part: previous.part ? { ...previous.part } : null };
  const powered = p.supplyOn && p.permit && !s.axis.fault;
  s.exposure = powered && q.Inspect;
  const target = powered && q.Position ? 0.3 : 0;
  // Local drive accepts a level request and finishes a move before reversing.
  if (powered && !s.axis.profile && Math.abs(s.axis.x - target) > 0.00025)
    s.axis = request(
      s.axis,
      { command: "MC_MoveAbsolute", distance: target, reverse: false },
      stageTuning,
    );
  if (powered)
    s.axis = advanceAxis(s.axis, stageTuning, ms, {
      jam: p.stageJam,
      limit: false,
    });
  else if (!s.axis.fault) s.axis = initialAxis(s.axis.x, true);
  if (powered && q.Load && !s.part) s.part = part(1 + s.passed + s.rejected);
  for (let i = 0; i < ms; i++) {
    const dt = 0.001;
    const a = belt(
      s.first,
      powered && q.Infeed ? p.frequency : 0,
      dt,
      p.beltJam,
    );
    const b = belt(
      s.second,
      powered && q.Outfeed ? p.frequency : 0,
      dt,
      p.beltJam,
    );
    s.stroke = doubleActing(s.stroke, powered && q.Extend, p.air, dt);
    if (p.strokeLimit !== undefined)
      s.stroke = Math.min(s.stroke, p.strokeLimit);
    s.gate = singleActing(s.gate, powered && q.Divert, regulated(p.air), dt);
    const w = s.part;
    if (w) {
      if (w.x < 1) w.x = Math.min(1, w.x + a.distance - s.first.distance);
      if (w.x === 1) w.y = Math.max(w.y, s.stroke);
      if (w.y === 0.3) {
        const stop = (powered && q.ReleaseStop) || w.x > 1.65 ? 2.45 : 1.65;
        const before = w.x;
        w.x = Math.min(stop, w.x + b.distance - s.second.distance);
        if (before < 2.1 && w.x >= 2.1) w.diverted = s.gate >= 0.049;
        if (w.x >= 2.45) {
          if (w.diverted) s.rejected++;
          else s.passed++;
          if (w.bad !== w.diverted) s.errors++;
          s.part = null;
        }
      }
    }
    s.first = a;
    s.second = b;
  }
  return s;
}
