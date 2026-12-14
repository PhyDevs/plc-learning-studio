import type { Simulation } from "../model";
import type { Timer } from "./timer";

export type Inputs = Readonly<Record<string, boolean>>;
export type Values = Readonly<Record<string, boolean | number>>;
export const historyLimit = 24;
export const cycleTimes = [5, 10, 15, 20, 25, 50] as const;

interface Memory {
  values: Values;
  timer?: Timer;
}
interface Context {
  inputs: Inputs;
  previous: Memory;
  cycle: number;
  at: number;
  firstScan: boolean;
}
interface Execution extends Memory {
  // Ordered operations for this specific invocation.
  steps: string[];
  // A test fixture can change a field signal after the input latch.
  field?: Inputs;
}

export interface Program {
  inputs: Inputs;
  initial: Values;
  outputs: string[];
  retained?: string[];
  execute(context: Context): Execution;
}

export interface Frame {
  cycle: number;
  at: number;
  duration: number;
  restart: boolean;
  inputs: Inputs;
  values: Values;
  steps: string[];
}

export interface Runtime {
  field: Inputs;
  memory: Memory;
  cycle: number;
  elapsed: number;
  history: readonly Frame[];
}

export interface Command {
  duration: number;
  changes?: Inputs;
  restart?: boolean;
}

export function createRuntime(program: Program): Simulation<Runtime, Command> {
  return {
    initial: () => ({
      field: program.inputs,
      memory: { values: program.initial },
      cycle: 0,
      elapsed: 0,
      history: [],
    }),
    step(state, { duration, changes, restart = false }) {
      if (!Number.isSafeInteger(duration) || duration <= 0)
        throw new RangeError("Expected a positive cycle time in ms");
      // Warm start preserves only declared retentive values. The observation
      // clock and scan numbers continue across this event.
      let previous = state.memory;
      if (restart) {
        const values = { ...program.initial };
        for (const key of program.retained ?? [])
          values[key] = previous.values[key];
        previous = { values };
      }
      const inputs = { ...state.field, ...changes };
      const cycle = state.cycle + 1;
      const at = state.elapsed;
      const { steps, field, ...memory } = program.execute({
        cycle,
        at,
        inputs,
        previous,
        firstScan: restart || cycle === 1,
      });
      // Only the final values reach the output image. Record the input
      // snapshot separately so later field changes cannot rewrite the trace.
      const frame: Frame = {
        cycle,
        at,
        duration,
        restart,
        inputs,
        values: memory.values,
        steps,
      };
      return {
        cycle,
        elapsed: at + duration,
        field: field ?? inputs,
        memory,
        history: [...state.history.slice(1 - historyLimit), frame],
      };
    },
  };
}

export function runExample(
  program: Program,
  commands: readonly Command[],
): Runtime {
  const simulation = createRuntime(program);
  return commands.reduce(simulation.step, simulation.initial());
}
