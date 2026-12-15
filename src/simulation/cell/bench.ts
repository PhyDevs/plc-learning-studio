import {
  advanceAxis,
  initialAxis,
  request,
  type Axis,
  type Tuning,
  type Disturbance,
  type Request,
} from "./motion";
export interface Reading {
  ms: number;
  axis: Axis;
}
export interface BenchState extends Reading {
  cycle: number;
  samples: Reading[];
}
export function fresh(p: Tuning): BenchState {
  const axis = initialAxis(p.rotary ? -0.4 : -0.04);
  return { axis, ms: 0, cycle: 0, samples: [{ ms: 0, axis }] };
}
export function advance(
  s: BenchState,
  p: Tuning,
  d: Disturbance,
  duration: number,
  r?: Request,
): BenchState {
  const accepted = r ? request(s.axis, r, p, d) : s.axis;
  const axis = advanceAxis(accepted, p, duration, d);
  const ms = s.ms + duration;
  const history =
    accepted.profile &&
    accepted.profile !== s.axis.profile &&
    r?.command !== "MC_Stop"
      ? [{ ms: s.ms, axis: s.axis }]
      : s.samples;
  return {
    axis,
    ms,
    cycle: s.cycle + 1,
    samples: [...history.slice(-1599), { ms, axis }],
  };
}
