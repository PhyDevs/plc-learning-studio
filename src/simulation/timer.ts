export type TimerKind = "TON" | "TOF" | "TP";

export interface Timer {
  input: boolean;
  startedAt: number | null;
  q: boolean;
  et: number;
}

export const idleTimer: Readonly<Timer> = {
  input: false,
  startedAt: null,
  q: false,
  et: 0,
};

// Called once per scan at its sample time. The triggering scan has ET = 0.
// PT is positive and fixed for the lifetime of an instance.
export function tickTimer(
  kind: TimerKind,
  prev: Readonly<Timer>,
  input: boolean,
  now: number,
  pt: number,
): Timer {
  if (!Number.isSafeInteger(pt) || pt <= 0)
    throw new RangeError("Expected a positive timer preset in ms");
  if (!Number.isSafeInteger(now) || now < (prev.startedAt ?? 0))
    throw new RangeError("Invalid timer sample time");
  const rising = input && !prev.input;
  let start = prev.startedAt;
  switch (kind) {
    case "TON":
      if (!input) return idleTimer;
      if (rising) start = now;
      break;
    case "TOF":
      if (input) return { ...idleTimer, input, q: true };
      if (prev.input) start = now;
      break;
    case "TP":
      // A new edge is eligible at expiry, never while a pulse is active.
      if (start !== null && now - start >= pt) {
        if (!input) return idleTimer;
        if (rising) start = now;
      } else if (start === null && rising) start = now;
      break;
  }
  if (start === null) return idleTimer;
  const et = Math.min(now - start, pt);
  return {
    input,
    startedAt: start,
    et,
    q: kind === "TON" ? et >= pt : et < pt,
  };
}
