import type { Simulation } from "../model";

export function detectEdges(previous: boolean, sample: boolean) {
  return { rising: sample && !previous, falling: !sample && previous };
}

// Simplified cyclic task with one input sample per scan.
export interface Scan {
  cycle: number;
  previous: boolean;
  rising: boolean;
  falling: boolean;
}
export const edgeDetector: Simulation<Scan, boolean> = {
  initial: () => ({ cycle: 0, previous: false, rising: false, falling: false }),
  step: ({ cycle, previous }, sample) => ({
    cycle: cycle + 1,
    previous: sample,
    ...detectEdges(previous, sample),
  }),
};

// Both tasks have been released. Each runs to completion in priority order.
// Capture the actual read separately from the value left after both tasks.
export function exchangeStatus(
  previous: boolean,
  input: boolean,
  readerFirst: boolean,
) {
  let shared = previous;
  let sample = false;
  const steps: string[] = [];
  function writer() {
    shared = input;
    steps.push(`Write ${shared}`);
  }
  function reader() {
    sample = shared;
    steps.push(`Read ${sample}`);
  }
  const order = readerFirst ? [reader, writer] : [writer, reader];
  order.forEach((task) => task());
  return { shared, sample, steps };
}
