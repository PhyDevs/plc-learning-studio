import type { ControllerPort } from "../io";
import type { Config } from "./config";
import { isFeed, isRotary } from "./config";
import { windowStart, windowEnd } from "./material";

export interface Inputs {
  fault: string;
  settled: boolean;
  clear: boolean;
  atHeight: boolean;
  home: boolean;
  encoder: number;
  detected: boolean;
  position: number;
  matched: boolean;
  stockEnd: boolean;
}
export interface Commands {
  stop: boolean;
  trip: number;
}
function initial() {
  return {
    step: "Ready",
    age: 0,
    fault: "",
    grip: false,
    success: 0,
    missed: 0,
    mark: 0,
    action: false,
    dwell: 0,
    qualifying: false,
    lastCycle: 0,
  };
}
export type Memory = ReturnType<typeof initial>;
interface Operator extends Commands {
  config: Config;
  time: number;
}
export const controller: ControllerPort<Memory, Inputs, Operator, Memory> = {
  initial,
  scan(previous, i, { config: c, time, stop }, dt) {
    const m = { ...previous, action: false, age: previous.age + dt };
    function enter(step: string) {
      m.step = step;
      m.age = 0;
      m.dwell = 0;
      m.qualifying = false;
    }
    const k = c.machine;
    const tracking = k === "tracking";
    if (i.fault && !m.fault) {
      m.fault = i.fault;
      enter("Stopping");
    }
    if (
      (stop || i.stockEnd) &&
      !["Stopping", "Stopped", "Fault"].includes(m.step)
    )
      enter("Stopping");
    if (m.step === "Stopping") {
      if (i.settled && m.age >= 50) enter(m.fault ? "Fault" : "Stopped");
      return m;
    }
    if (["Fault", "Stopped", "Done"].includes(m.step)) return m;
    if (m.step === "Ready") {
      enter(
        c.manual
          ? "Index"
          : k === "xyz"
            ? "Grip"
            : isFeed(k)
              ? "Detect"
              : k === "web"
                ? "Wind"
                : isRotary(k)
                  ? "Coupled"
                  : "Traverse",
      );
    }
    if (c.manual || k === "xy" || k === "gantry") {
      if (m.age > 0 && i.settled) enter("Done");
    } else if (k === "xyz") {
      if (m.step === "Grip" && m.age >= 150) {
        m.grip = true;
        enter("Lift");
      } else if (m.step === "Lift" && i.clear) enter("Transfer");
      else if (m.step === "Transfer" && i.settled && i.atHeight) enter("Lower");
      else if (m.step === "Lower" && i.settled && m.age > 0) enter("Release");
      else if (m.step === "Release" && m.age >= 120) {
        m.grip = false;
        m.success++;
        m.lastCycle = time;
        enter("Done");
      }
    } else if (isRotary(k)) {
      const mode = c.coupled ? "Coupled" : "Decoupled";
      if (m.step !== mode) enter(mode);
    } else if (isFeed(k)) {
      if (i.detected) {
        if (m.step === "Detect" || (m.step === "Return" && i.home)) {
          m.mark = i.encoder;
          enter("Match");
        } else m.missed++;
      }
      if (m.step === "Return" && i.home) enter("Detect");
      if (m.step === "Match" && previous.step === "Match") {
        // Timing starts at the first qualifying sample. The preceding
        // scan interval is unknown and cannot count toward the dwell.
        m.qualifying =
          i.matched &&
          i.position >= windowStart(tracking) &&
          i.position <= windowEnd(tracking);
        m.dwell = m.qualifying && previous.qualifying ? m.dwell + dt : 0;
        if (m.dwell >= (tracking ? 80 : 60)) {
          m.success++;
          m.action = true;
          m.lastCycle = time;
          enter("Return");
        } else if (i.position > windowEnd(tracking)) {
          m.missed++;
          enter("Return");
        }
      }
    }
    return m;
  },
};
