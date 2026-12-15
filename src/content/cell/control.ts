import {
  setup,
  type Controller,
  type Setup,
} from "../../simulation/cell/drive/config";
import { preset, type System } from "../../simulation/cell/systems";
import type { Technology } from "../../simulation/cell/technologies";
import type { Command } from "../../simulation/cell/motion";

interface Experiment {
  name: string;
  system: System;
  motor?: Technology;
  problem: string;
  change: string;
  evidence: string;
  why: string;
  b: Partial<Controller>;
  prepare?: (p: Setup) => void;
}
export function configure(e: Experiment) {
  const p = setup(preset(e.system, e.motor));
  p.controls[1] = { ...p.controls[0], ...e.b };
  e.prepare?.(p);
  return p;
}
export const experiments: Experiment[] = [
  {
    name: "Feedforward and tracking",
    system: "screw",
    b: { vff: 0, aff: 0 },
    problem:
      "An inspection slide arrives on time but its image smears during the scan. Can feedback alone track cruise speed?",
    change:
      "Run both drives. On B restore velocity feedforward, then acceleration feedforward. Repeat the same stroke after each change.",
    evidence:
      "Compare following error on the constant-speed section and near the two ramps.",
    why: "Velocity feedforward supplies motion before position error accumulates. Acceleration feedforward estimates the effort needed to change speed. A scanning camera needs both timing and tracking accuracy.",
  },
  {
    name: "Weak position gain",
    system: "screw",
    b: { kp: 6, vff: 0 },
    prepare: (p) => {
      p.controls[0].vff = 0;
    },
    problem:
      "The slide lags the moving inspection window. How much error is needed to generate a given speed?",
    change:
      "Raise B position gain from 6 to 24 per second with velocity feedforward off.",
    evidence:
      "Compare cruise lag and the time each load enters the settling band.",
    why: "Without velocity feedforward, v ≈ Kp e. Small gain requires a larger error to sustain cruise. This can break inspection timing even when final alignment is good.",
  },
  {
    name: "Excessive position gain",
    system: "belt",
    b: { kp: 210 },
    prepare: (p) => {
      for (const c of p.controls) {
        c.vff = 0;
        c.delay = 6;
      }
    },
    problem:
      "A fast correction excites a delayed carriage. When does higher gain become counterproductive?",
    change:
      "Reduce B position gain in stages while keeping the same 6 ms delay.",
    evidence:
      "Inspect velocity reversals, error crossings and possible trips. Compare A at the same delay.",
    why: "Late feedback can request acceleration after the carriage has crossed the target. An outer loop faster than its inner speed response can make a feeder hunt.",
  },
  {
    name: "Damping and resonance",
    system: "belt",
    b: { kv: 15, ki: 7000 },
    prepare: (p) => {
      p.rig.dampingRatio = 0.035;
      p.rig.stiffness = 25000;
      p.pulse = true;
    },
    problem:
      "A compliant belt shakes after a force pulse. Is the motor or the load still moving?",
    change:
      "Compare shaft and load on B. Increase velocity P, lower I and repeat with more link damping.",
    evidence:
      "Look for alternating shaft and carriage velocities after the pulse and compare decay.",
    why: "Two inertias store energy in the stretched span. Velocity feedback and mechanical dissipation remove energy. Aggressive integration can keep exciting a transfer belt.",
  },
  {
    name: "Windup and recovery",
    system: "screw",
    b: { antiWindup: false },
    prepare: (p) => {
      for (const c of p.controls) {
        c.currentLimit = 1;
        c.ki = 7000;
        c.integralLimit = 4;
        c.following = 0.18;
      }
    },
    problem:
      "An actuator cannot produce the requested acceleration. Why does one slide keep driving after the ramp?",
    change:
      "Compare A with conditional integration and B without it. Reduce the integral clamp on B.",
    evidence:
      "Compare integral effort during saturation and the exit from the current limit.",
    why: "A stored velocity error keeps contributing effort after the request reverses. Conditional integration permits unwinding but blocks further accumulation into saturation.",
  },
  {
    name: "Load disturbance rejection",
    system: "linear",
    b: { mode: "open" },
    prepare: (p) => {
      p.pulse = true;
      p.external = -18;
    },
    problem:
      "A product pushes back on the slide after positioning. Can planned thrust remove the offset?",
    change:
      "Compare A with B in open loop. Repeat with a smaller load pulse, then enable the cascade on B.",
    evidence:
      "Inspect peak displacement and recovery after the 250 ms force pulse. A trip is a possible result.",
    why: "Feedforward predicts the unloaded motion. Only feedback detects the extra force and restores alignment. This matters when an operation begins after the drive reports Done.",
  },
  {
    name: "Payload and inertia estimate",
    system: "table",
    b: { inertiaScale: 0.35 },
    prepare: (p) => {
      p.loadFactor = 2;
      p.profile.acceleration = 3;
    },
    problem:
      "A loaded fixture has a larger moment of inertia. Is the original drive estimate still appropriate?",
    change:
      "Compare the table before and after the payload doubles at 500 ms. Raise B inertia estimate toward the new total.",
    evidence:
      "Look for lag during speed changes and compare correction effort.",
    why: "The scheduled mass changes at constant velocity by assumption. A low inertia estimate produces too little acceleration torque and scales down the velocity controller. Fixture changes can invalidate a previously useful tuning.",
  },
  {
    name: "Delay and sampling",
    system: "screw",
    b: { delay: 22 },
    problem:
      "The motion controller receives old samples. Is this equivalent to delaying the PLC request?",
    change:
      "Reduce B feedback delay. Then increase the shared communication delay and compare both axes.",
    evidence:
      "Compare the PLC and receipt timestamps, the velocity loop corrections and any ringing.",
    why: "Transport delay before the move shifts its start. Delayed feedback adds phase lag on every correction, reducing the damping of a fast axis.",
  },
  {
    name: "Torque ceiling and aggressive ramps",
    system: "screw",
    b: { currentLimit: 0.75 },
    prepare: (p) => {
      p.profile.acceleration = 3;
      p.profile.smooth = false;
    },
    problem:
      "A programmed ramp exceeds the available shaft effort. Will a faster profile improve throughput?",
    change:
      "Raise B current ceiling and then halve profile acceleration. Compare the same stroke.",
    evidence:
      "Inspect effort clipping and following error during acceleration.",
    why: "The ramp generator ignores motor limits. Net torque divided by inertia sets achievable acceleration. Tracking cannot be recovered by raising gain alone while torque is saturated.",
  },
  {
    name: "Gear ratio and screw lead",
    system: "screw",
    b: { gearSetting: 2.5 },
    problem:
      "Two engineering projects use different motor turns per output turn. How far does the carriage actually travel?",
    change:
      "Correct B configured ratio to 2. Try a different mechanical reduction on both axes, then halve lead.",
    evidence:
      "Compare the physical load, measured travel, motor speed and reflected inertia.",
    why: "A wrong ratio corrupts the distance per count. A physical reduction changes speed, torque and reflected inertia. Check both the machine and its coordinate conversion when replacing a gearbox.",
  },
  {
    name: "Belt elasticity",
    system: "belt",
    b: { encoder: "load" },
    prepare: (p) => {
      p.rig.stiffness = 25000;
      p.rig.dampingRatio = 0.08;
      p.pulse = true;
    },
    problem:
      "An encoder reports position while the payload vibrates at a packaging station.",
    change:
      "Compare A motor feedback and B carriage feedback. Increase link stiffness and rerun the pulse.",
    evidence:
      "Check relative displacement and the oscillation period after load contact.",
    why: "The two-body mode depends on stiffness and reduced mass. Measuring downstream reveals stretch, but also puts a flexible element inside the position loop.",
  },
  {
    name: "Backlash at reversal",
    system: "rack",
    b: { encoder: "load" },
    prepare: (p) => {
      p.rig.backlash = 0.004;
    },
    problem:
      "A gantry returns to a different witness mark after reversing direction.",
    change: "Run the stroke, then request zero. Repeat at zero backlash.",
    evidence:
      "Compare motor and load coordinates during reversal. Inspect the error seen by each controller.",
    why: "The pinion must cross a gap before transferring force to the opposite flank. A motor encoder can indicate zero error while the bed coasts independently.",
  },
  {
    name: "Holding a vertical load",
    system: "lift",
    b: { gravity: false },
    problem: "How does the axis develop holding torque when a brake releases?",
    change:
      "Compare A with compensation and B without it. Increase payload and issue a return to zero.",
    evidence:
      "Look for sag, the integral contribution at rest and negative power on the way down.",
    why: "A gravity bias supplies holding effort before error builds. Otherwise the velocity integrator must acquire it. Shaft energy absorbed on descent still needs a destination in the electrical system.",
  },
  {
    name: "Brake sequencing",
    system: "lift",
    b: { brakeWait: 0 },
    prepare: (p) => {
      p.brakeRelease = 200;
      p.controls[0].brakeWait = 200;
    },
    problem:
      "A lift starts its trajectory before the holding brake has opened.",
    change:
      "Compare B with no wait against A with a wait equal to the modeled release time. Then match B to A.",
    evidence:
      "Step through release and inspect accumulated error and current while the shaft is constrained.",
    why: "Motion demand can grow against a locked shaft. The model exposes timing mismatch only. A timer here cannot verify a physical brake or establish safe operation.",
  },
  {
    name: "Encoder resolution",
    system: "screw",
    b: { resolution: 0.03125 },
    prepare: (p) => {
      p.profile.speed = 0.025;
      p.target = 0.025;
    },
    problem:
      "A slow inspection feed has uneven velocity readings despite smooth travel.",
    change:
      "Compare B at 1/32 of the nominal count density with A at full resolution.",
    evidence:
      "Inspect raw and filtered velocity at low speed. Increase count density on B.",
    why: "A finite difference reports zero between count changes and a jump when a count arrives. Position resolution and sampling interval together set the smallest visible speed increment.",
  },
  {
    name: "Noise and filtering",
    system: "belt",
    b: { filter: 12, noise: 2 },
    prepare: (p) => {
      p.controls[0].noise = 2;
      p.controls[0].filter = 0;
    },
    problem:
      "A speed estimate amplifies encoder noise. How much filtering can the drive tolerate?",
    change:
      "Increase B velocity filter time and observe the response as well as noise. Both receive the same seeded perturbation.",
    evidence:
      "Compare raw speed, filtered speed and motor current near standstill and during ramps.",
    why: "Differencing amplifies high frequency noise. A low-pass estimate suppresses these changes while introducing lag. Both affect actuator wear and settling.",
  },
  {
    name: "Feedback polarity",
    system: "screw",
    b: { reversed: true },
    problem: "A motor replacement reverses the sign of position feedback.",
    change:
      "Run at reduced playback speed. Compare B measured direction to actual load travel. Restore normal direction in Feedback.",
    evidence:
      "Look for growing positive correction and a following-error trip.",
    why: "An inverted sign turns subtraction into positive feedback. The simulation monitors error and freezes a tripped axis. This is a virtual diagnosis only.",
  },
  {
    name: "Scaling and following-error threshold",
    system: "linear",
    b: { positionScale: 1.15, velocityScale: 0.8, following: 0.001 },
    problem:
      "The drive velocity display disagrees with a separate scale. Is a following-error alarm sufficient to catch it?",
    change:
      "Compare B with A. Restore velocity scale first, then position scale, and vary the error threshold.",
    evidence:
      "Compare actual load travel with the encoder coordinate even when indicated error is small.",
    why: "Scaling changes the controller’s definition of distance and speed. A threshold observes that reported coordinate and cannot prove that the product is aligned.",
  },
  {
    name: "Open-loop step loss",
    system: "screw",
    motor: "stepper",
    b: { currentLimit: 0.35 },
    problem:
      "A feeder completes its pulse count without completing its stroke.",
    change:
      "Lower B current or raise speed. Compare net missed steps with the independent encoder.",
    evidence:
      "Watch available torque fall with speed and compare delivered travel at pulse completion.",
    why: "The model loses groups of four full steps when the rotor cannot track the commanded field. Pulse count alone does not measure rotor angle.",
  },
  {
    name: "Induction slip",
    system: "conveyor",
    motor: "induction",
    b: { currentLimit: 0.65 },
    prepare: (p) => {
      p.pulse = true;
      p.external = -40;
    },
    problem:
      "A variable-frequency conveyor delivers different travel under load.",
    change:
      "Compare the same VFD ramp under two current ceilings. Change the frequency ceiling and repeat.",
    evidence:
      "Compare synchronous and rotor speeds, slip and the final registration error.",
    why: "The induction rotor needs relative speed to generate torque. The scalar frequency drive here has no final position correction. A registration sensor serves a different purpose from a speed setpoint.",
  },
  {
    name: "Switch and index homing",
    system: "belt",
    b: { singleTurn: true },
    prepare: (p) => {
      p.homing = "index";
      p.rig.feedback = "absolute";
      p.offset = 0.01;
    },
    problem:
      "After a power cycle the same shaft angle can belong to different turns. How is a datum recovered?",
    change:
      "Power off and on. Queue Home and watch the events. Repeat with switch only, then calibrated absolute referencing.",
    evidence:
      "Compare switch capture, the next index and the coordinate after deceleration. B loses its volatile turn count.",
    why: "An index repeats every shaft turn. A switch selects a region. The controller assigns an offset at capture while the load still needs travel to stop.",
  },
];
export const commandNotes: Record<Command, string> = {
  MC_Power:
    "Toggle enable at standstill. A power cycle clears volatile reference information.",
  MC_Home:
    "Seek a reference or restore the calibrated absolute datum. A physical search latches an offset before stopping.",
  MC_MoveAbsolute:
    "Request a coordinate. A replacement during motion decelerates to rest before replanning.",
  MC_MoveRelative:
    "Add the requested distance to the reported position at acceptance.",
  MC_MoveVelocity:
    "Ramp to signed speed until a replacement command, stop or limit. Use a short run.",
  MC_Stop:
    "Interrupt the demand with a deceleration ramp. Initial acceleration resets at the interruption.",
  MC_Reset:
    "Clear a latched drive fault after restoring feedback, then enable and reference as needed.",
};
