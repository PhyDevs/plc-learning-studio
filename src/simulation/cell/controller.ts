import { createRuntime, type Program, type Runtime } from "../runtime";
import { idleTimer, tickTimer } from "../timer";
import { off, type CellController, type Digital, type Outputs } from "./io";

const names = [
  "Feed",
  "Transfer",
  "Retract",
  "Index",
  "Inspect",
  "Route",
  "Reload",
];
const inputs: Digital = {
  Ready: false,
  Present: false,
  AtTransfer: false,
  OutLimit: false,
  InLimit: false,
  Transferred: false,
  AtCamera: false,
  InPosition: false,
  Defect: false,
  GateOut: false,
  StageFault: false,
};
const jogs = (jog: Outputs) =>
  Object.fromEntries(
    Object.entries(jog).map(([name, value]) => ["Jog" + name, value]),
  );
const keys = Object.keys(off) as (keyof Outputs)[];
function lineProgram(preset: number, omitInspectionCall: boolean): Program {
  return {
    inputs: { ...inputs, ...jogs(off), Run: false, Manual: false },
    initial: { ...off, Step: 0, Reject: false, ET_ms: 0 },
    outputs: keys,
    execute({ inputs: i, previous, at }) {
      const active = i.Run && i.Ready;
      const before = Number(previous.values.Step);
      let step = before,
        reject = !!previous.values.Reject;
      const q = { ...off };
      const timer =
        omitInspectionCall && before === 4
          ? (previous.timer ?? idleTimer)
          : tickTimer(
              "TON",
              previous.timer ?? idleTimer,
              active && !i.Manual && before === 4 && i.InPosition && i.AtCamera,
              at,
              preset,
            );
      if (active && i.Manual) {
        for (const key of keys) q[key] = i["Jog" + key];
      } else if (active) {
        switch (step) {
          case 0:
            q.Infeed = !i.AtTransfer;
            if (i.AtTransfer) step = 1;
            break;
          case 1:
            q.Extend = true;
            if (i.OutLimit && i.Transferred) step = 2;
            break;
          case 2:
            if (i.InLimit) step = 3;
            break;
          case 3:
            q.Position = true;
            q.Outfeed = !i.AtCamera;
            if (i.AtCamera && i.InPosition) step = 4;
            break;
          case 4:
            q.Position = true;
            q.Inspect = i.AtCamera && i.InPosition;
            if (timer.q) {
              reject = i.Defect;
              step = 5;
            }
            break;
          case 5:
            q.Divert = reject;
            q.ReleaseStop = i.GateOut === reject;
            q.Outfeed = q.ReleaseStop;
            if (!i.Present) step = 6;
            break;
          case 6:
            q.Load = !i.Present;
            if (i.Present) {
              reject = false;
              step = 0;
            }
            break;
        }
      }
      const label = !active
        ? "Outputs off"
        : i.Manual
          ? "Manual"
          : names[before];
      return {
        timer,
        values: {
          ...q,
          Step: step,
          ET_ms: timer.et,
          Reject: reject,
          Executed: before,
        },
        steps: [
          label,
          ...keys.filter((k) => q[k]),
          ...(step === before ? [] : ["Next · " + names[step]]),
        ],
      };
    },
  };
}
export const program = lineProgram(300, false);
function controller(source: Program): CellController<Runtime> {
  const runtime = createRuntime(source);
  return {
    initial: runtime.initial,
    scan(memory, image, panel, duration) {
      const next = runtime.step(memory, {
        duration,
        changes: {
          ...image.di,
          Run: panel.run,
          Manual: panel.manual,
          ...jogs(panel.jog),
        },
      });
      const v = next.memory.values;
      const outputs = { ...off };
      for (const key of keys) outputs[key] = !!v[key];
      return {
        memory: next,
        outputs,
        watch: { ...v },
        step: panel.manual ? "Manual" : names[Number(v.Step)],
        trace: next.history.at(-1)!.steps,
      };
    },
  };
}
export const automatic = controller(program);
export const earlyInspection = controller(lineProgram(40, false));
export const unservicedInspection = controller(lineProgram(300, true));
