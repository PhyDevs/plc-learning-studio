import {
  configuration,
  type Config,
  type Machine,
} from "../../simulation/cell/group/config";
import { tau } from "../../simulation/cell/physics";

interface Teaching {
  name: string;
  principle: string;
  terms: string;
  roles: string[];
  code: string;
  mistake: string;
}
export const teaching: Record<Machine, Teaching> = {
  xy: {
    name: "XY Cartesian stage",
    principle:
      "A tool following a seam needs a contour, even when both endpoint switches would pass. The group plans distance s(t) once. A straight line uses q = R(θ) · [X,Y] s/L. A circle uses R(θ) · [r sin(s/r), r(1 − cos(s/r))]. Rotating the work frame changes axis demand. Normal acceleration v²/r consumes headroom even at constant speed.",
    terms: "Bahnfehler · contour error / Arbeitssystem · work frame",
    roles: [
      "Belt carriage carries the long stroke. Watch how the acceleration plateau ends before the shorter screw axis would stop on its own.",
      "Screw cross-slide sets the transverse coordinate. Compare the nearest contour distance with error to the time-matched point.",
    ],
    code: "IF GroupReady AND Auto AND NOT Fault THEN\n    Xcmd := OriginX + UnitX * PathDistance;\n    Ycmd := OriginY + UnitY * PathDistance;\nEND_IF;",
    mistake:
      "A shared start edge cannot guarantee simultaneous arrival. Reserve centripetal acceleration and curvature jerk before increasing feed.",
  },
  xyz: {
    name: "XYZ pick & place",
    principle:
      "The lift must clear a fixture before XY can transfer a part. The sequencer closes the gripper, raises Z to 140 mm and overlaps the remaining rise with XY once measured Z crosses clearance. It waits for the transfer and full lift, then lowers, settles and releases. Overlap saves time only if the real swept volume permits it.",
    terms: "Greifer · gripper / Freigabehöhe · clearance height",
    roles: [
      "Transfer belt waits on lift clearance. Its completion belongs to the group.",
      "Cross-slide follows the same distance clock as X. Early release would drop the part short.",
      "The vertical servo carries gravity and releases a holding brake. Grip confirmation is modeled by a dwell. No vacuum, added part mass or collision solver.",
    ],
    code: "CASE Step OF\n  10: CloseGrip := TRUE; IF Closed THEN Step := 20; END_IF;\n  20: RaiseZ := TRUE; IF Zactual >= Clearance THEN Step := 30; END_IF;\n  30: Transfer := TRUE; IF XYdone AND Zup THEN Step := 40; END_IF;\nEND_CASE;",
    mistake:
      "A commanded height is not proof of clearance. Check actual travel and gripper state before releasing the next step.",
  },
  gantry: {
    name: "Dual-drive gantry",
    principle:
      "Two belt servos share a beam. The teaching spring applies Fleft = K(xR − xL) + 120(vR − vL) and the opposite force on the right, with linear damping in N·s/m. The regulator subtracts g·(x̂L − x̂R) from left speed and adds it to right speed, limited to 0.07 m/s. This lumped compliance approximates skew, without stress or frame modes.",
    terms: "Schiefstand · skew / Querträger · crossbeam",
    roles: [
      "The left readhead supplies one end of the difference signal. Its correction can be nonzero even with exactly the same reference on both drives.",
      "An opposing load or weaker right drive twists the beam. A biased encoder can make electrical alignment disagree with the actual load positions.",
    ],
    code: "Skew := LeftMeasured - RightMeasured;\nTrim := LIMIT(-0.07, SkewGain * Skew, 0.07);\nLeftSpeed := CommonSpeed - Trim;\nRightSpeed := CommonSpeed + Trim;",
    mistake:
      "Two stiff position loops can fight each other when the datums disagree. Compare measured skew, physical skew and reaction force first.",
  },
  gear: {
    name: "Electronic gearing",
    principle:
      "A registration shaft follows an encoder without a mechanical gear train. Position lock requests θs = r θm + φ. Speed lock requests ωs = r ωm and leaves accumulated phase error alone. Changing r online changes the absolute phase target. The follower has finite catch-up authority. MC_GearIn and MC_GearOut are conceptual analogies for engaging and releasing the link.",
    terms: "Leitachse · master / Folgeachse · follower / Übersetzung · ratio",
    roles: [
      "The master encoder supplies unwrapped angle and filtered velocity. Reverse the ratio while the master continues forward.",
      "The slave drive must accelerate its own inertia. A large phase debt persists if the new demand consumes all available speed.",
    ],
    code: "IF Linked THEN\n    AngleDemand := Ratio * MasterAngle + Phase;\n    SpeedDemand := Ratio * MasterSpeed;\nELSE\n    SpeedDemand := 0.0;\nEND_IF;",
    mistake:
      "Comparing only speeds hides a lost pitch. Decoupling here ramps the follower to rest. Re-engaging position mode targets absolute phase.",
  },
  cam: {
    name: "Electronic cam",
    principle:
      "Replace a shaped disk and follower with a table evaluated at the measured master angle plus phase. For slave angle f(θ), ωs = f′ωm and αs = f″ωm² + f′αm. Quintic segments use 10u³ − 15u⁴ + 6u⁵ and stop at each knot. Linear corners jump in velocity. A finite drive cannot reproduce their impulsive acceleration. MC_CamIn and MC_CamOut describe the coupling concept.",
    terms: "Kurvenscheibe · cam / Rast · dwell / Phasenversatz · phase offset",
    roles: [
      "The shaft encoder addresses the profile, even as the cycle speeds up or slows down. One-shot evaluation clamps at the table ends.",
      "The follower sees a constrained version of the curve. Inspect the raw slope and curvature beside the axis demand and actual position.",
    ],
    code: "PhaseAngle := MasterAngle + Offset;\nIF Linked THEN\n    SlavePosition := CamValue;\n    SlaveVelocity := CamSlope * MasterVelocity;\nEND_IF;",
    mistake:
      "A periodic seam with unequal endpoint positions demands a step. Even equal positions may have unequal slopes. Check the return as carefully as the rise.",
  },
  saw: {
    name: "Flying saw",
    principle:
      "Keep feeding stock while a carriage accelerates alongside it. Latch feed at registration. Require position and speed agreement for 60 ms between 125 and 220 mm of measured travel. Pulse a virtual cut, decouple and return before the next pitch. Available cycle time is pitch divided by feed speed. No cutting forces or blade dynamics are modeled.",
    terms: "Fliegende Säge · flying saw / Gleichlauf · synchronous travel",
    roles: [
      "A conveyor servo advances the stock continuously. A registration event during return consumes that pitch.",
      "The traveling station follows a moving coordinate, then returns to zero. A pulse records the operation without modeling tooling.",
    ],
    code: "InWindow := Travel >= 0.125 AND Travel <= 0.220;\nSyncOK := ABS(PositionError) < Tol AND ABS(SpeedError) < 0.012;\nPermit := InWindow AND SyncOK AND DwellMet;",
    mistake:
      "Equal velocity at the wrong position gives the wrong length. Inspect actual registration at the pulse, including sensing delay.",
  },
  tracking: {
    name: "Conveyor tracking",
    principle:
      "A part crosses a virtual photoeye. The PLC latches belt encoder position at the next scan. Estimated part travel is x̂belt − x̂latch + offset. The tracker aims at the moving part and must remain aligned for 80 ms inside 190–270 mm. The ideal workpiece travels with the actual belt without slip. Position error from delayed detection grows roughly as v·Δt.",
    terms: "Werkstückverfolgung · part tracking / Lichtschranke · photoeye",
    roles: [
      "The pulley encoder measures belt travel. Filtered differences estimate speed. The true part crosses the photoeye between scans.",
      "The screw slide intercepts the extrapolated part coordinate. Compare the PLC acceptance count with physically registered operations.",
    ],
    code: "IF Detected AND NOT Previous THEN Latch := BeltPosition; END_IF;\nPrevious := Detected;\nTarget := BeltPosition - Latch + Offset;\nTrackOK := ABS(Target - SlideMeasured) < Tolerance;",
    mistake:
      "A fixed time delay assumes constant belt speed. Use a position latch and verify the residual error against a moving workpiece.",
  },
  web: {
    name: "Winder & unwinder",
    principle:
      "The feed reel meters web and the take-up reel applies tension torque with speed trim. v = ωR, R² = Rc² + thickness·L/π. A uniform annulus adds J = ρπb(R⁴ − Rc⁴)/2. Web tension is max(0,1200·stretch + 8·Δv) in N. The two shafts feel opposite T·R torques. This is a compliant span with no slip, dancer or detailed web transport.",
    terms: "Bahnzug · web tension / Wickeldurchmesser · roll diameter",
    roles: [
      "The unwind speed reference increases as the supply shrinks. Positive rotation pays out. Watch the stored roll inertia fall.",
      "Torque bias is (Tset + g·(Tset − T))·R plus speed regulation, friction and acceleration feedforward. Compensation off holds the bias radius at 45 mm.",
    ],
    code: "UnwindSpeed := LineSpeed / SupplyRadius;\nBias := TensionSet + Gain * (TensionSet - Tension);\nTorqueBias := Bias * TakeUpRadius;\nSurfaceError := TakeUpSpeed * TakeUpRadius - FeedSpeed * SupplyRadius;",
    mistake:
      "Identical shaft speeds stretch or slacken the web as diameters diverge. Holding torque constant makes tension fall with increasing radius.",
  },
};
export interface Exercise {
  machine: Machine;
  title: string;
  problem: string;
  change: string;
  expected: string;
  consequence: string;
  remedy: string;
  preset?: (c: Config) => void;
}
export const experiments: Exercise[] = [
  {
    machine: "xy",
    title: "Contour or endpoint?",
    problem: "A dispenser leaves the seam despite passing the endpoint check.",
    change:
      "Run independent positioning, note the peak contour error, then choose Line and repeat.",
    expected:
      "The shorter Y stroke ends first in independent mode. The shared clock keeps the line nearly straight.",
    consequence:
      "The part can pass a final-position test with an unusable bead.",
    remedy:
      "Coordinate on distance and qualify contour error over the entire stroke.",
    preset: (c) => {
      c.kind = "independent";
    },
  },
  {
    machine: "xy",
    title: "Tight circle, slow Y",
    problem: "A bore contour exceeds the Y travel rate.",
    change:
      "Raise Y speed from 0.08 m/s and vary radius. Compare planned times.",
    expected:
      "The slow member stretches the entire move. At higher feeds curvature consumes the remaining acceleration budget.",
    consequence: "Increasing only X speed may save no cycle time.",
    remedy: "Budget normal acceleration and jerk at the smallest radius.",
    preset: (c) => {
      c.kind = "circle";
      c.axes[1].p.profile.speed = 0.08;
    },
  },
  {
    machine: "xy",
    title: "Unequal ramp limits",
    problem: "A heavy cross-slide cannot accelerate with X.",
    change:
      "Change Y acceleration from 0.3 to 1.6 m/s². Rotate the work frame.",
    expected:
      "The component along Y sets the common time whenever its projected limit binds.",
    consequence: "Fixture orientation changes throughput.",
    remedy: "Project the ramp limits into path coordinates before planning.",
    preset: (c) => {
      const p = c.axes[1].p.profile;
      p.acceleration = p.deceleration = 0.3;
    },
  },
  {
    machine: "xyz",
    title: "Overlap lift and transfer",
    problem: "A serial transfer wastes part of the lift stroke.",
    change:
      "Compare cycle time at 125 and 60 mm clearance. Step through the gripper dwell.",
    expected:
      "Earlier clearance lets XY move during the remaining lift. Release waits for placement.",
    consequence: "Premature transfer risks interference.",
    remedy:
      "Use a validated clearance condition and confirm the grip independently.",
  },
  {
    machine: "gantry",
    title: "Unequal gains",
    problem: "The right belt drive lags the left.",
    change: "Compare right velocity gain 25 and 85. Raise skew gain from zero.",
    expected:
      "A slower velocity regulator responds later. Opposite trims reduce measured mismatch.",
    consequence: "One carriage can pull against the other.",
    remedy: "Match the local loops before increasing cross correction.",
    preset: (c) => {
      c.axes[1].p.controls[0].kv = 25;
      c.correction = 0;
    },
  },
  {
    machine: "gantry",
    title: "Off-centre tooling",
    problem: "One support carries a larger resisting load.",
    change:
      "Alter right resistance, payload, beam stiffness and current limit.",
    expected:
      "Higher resistance produces unequal torque. With insufficient current, skew grows or the drive trips.",
    consequence: "The beam transfers force to the other motor.",
    remedy: "Balance the payload and leave current margin for both drives.",
    preset: (c) => {
      c.axes[1].external = -45;
      c.axes[1].p.rig.load = 45;
    },
  },
  {
    machine: "gantry",
    title: "Two false zeros",
    problem: "Electrical squareness disagrees with a physical gauge.",
    change:
      "Remove the right encoder bias, then introduce delay. Compare measured and true skew.",
    expected:
      "A biased drive corrects a nonexistent error. Delay creates a speed-dependent mismatch.",
    consequence: "The structure can be preloaded even when readouts agree.",
    remedy: "Establish a common datum and align measurement times.",
    preset: (c) => {
      c.axes[1].offset = 0.003;
    },
  },
  {
    machine: "gear",
    title: "Reverse a registration shaft",
    problem: "Opposing rollers require opposite shaft directions.",
    change:
      "Try ratios +1 and −1. Change ratio during motion, disengage and re-engage.",
    expected:
      "The ratio sign reverses speed. Position lock also tries to recover the accumulated angular difference.",
    consequence: "An abrupt ratio change can require many turns of catch-up.",
    remedy: "Plan coupling with phase alignment and spare speed.",
    preset: (c) => {
      c.ratio = -1;
    },
  },
  {
    machine: "gear",
    title: "Speed match without phase",
    problem: "A follower runs at the correct rate but misses registration.",
    change:
      "Increase master speed to 3 rad/s, then reduce it. Switch from speed to position lock.",
    expected:
      "Speed coupling preserves phase debt after saturation. Position lock recovers when authority returns.",
    consequence: "Correct speed alone can leave a printed mark displaced.",
    remedy: "Check phase under acceleration and use a position window.",
    preset: (c) => {
      c.velocityOnly = true;
      c.ratio = 2;
    },
  },
  {
    machine: "gear",
    title: "Stop the axis group",
    problem: "A follower trips during synchronized operation.",
    change:
      "Observe the automatic trip at 600 ms. Compare with Stop group before the trip.",
    expected:
      "The failed member holds ideally. Healthy peers ramp down and the sequence latches the fault.",
    consequence: "Relative position is lost during braking.",
    remedy:
      "Correct the cause and restore registration before restarting. Reset recreates this fixture.",
    preset: (c) => {
      c.tripAt = 600;
    },
  },
  {
    machine: "cam",
    title: "Demand beyond available torque",
    problem: "A compressed cam rise creates a large acceleration peak.",
    change:
      "Compare 4 and 1 rad/s. Widen the rise and switch from linear to quintic interpolation.",
    expected:
      "The curvature term grows with speed squared. An abrupt corner or short rise separates demand from output.",
    consequence: "The follower can miss the dwell entirely.",
    remedy:
      "Redistribute rise angle and reduce speed until the full cycle tracks.",
    preset: (c) => {
      c.masterSpeed = 4;
      c.table[1].master = tau / 8;
    },
  },
  {
    machine: "cam",
    title: "Align a dwell",
    problem: "The follower arrives too late in the master cycle.",
    change:
      "Change phase by ±45° at low speed. Disable periodic execution and watch the end.",
    expected:
      "Positive phase advances each feature. One-shot motion stops at the last table value.",
    consequence:
      "Changing phase under load can require a discontinuous catch-up.",
    remedy: "Align at rest and check both ends of a periodic table.",
    preset: (c) => {
      c.masterSpeed = 1;
      c.phase = Math.PI / 4;
    },
  },
  {
    machine: "saw",
    title: "Match, pulse and return",
    problem: "A continuous line cannot pause between operations.",
    change:
      "Reduce pitch or raise feed. Compare matching time with the return interval.",
    expected:
      "A pulse is possible only inside the window. Registration during return counts as missed.",
    consequence: "A faster line may produce fewer accepted parts.",
    remedy: "Allow time for acceleration, synchronous dwell and return.",
  },
  {
    machine: "saw",
    title: "Carriage too slow",
    problem: "The carriage cannot catch moving stock.",
    change:
      "Raise carriage speed above feed, then increase acceleration and jerk if necessary.",
    expected:
      "At 0.08 m/s the carriage falls behind 0.18 m/s stock. The window expires without a pulse.",
    consequence: "A time-only trigger would produce an off-register operation.",
    remedy: "Require both velocity and position matching with dwell.",
    preset: (c) => {
      c.masterSpeed = 0.18;
      c.axes[1].p.profile.speed = 0.08;
    },
  },
  {
    machine: "tracking",
    title: "Intercept a changing belt",
    problem: "A workpiece changes speed after crossing the photoeye.",
    change:
      "Change feed while matching. Compare 5 and 50 ms scans, then tune the registration offset.",
    expected:
      "Encoder displacement follows the speed change. A late latch biases the actual intercept.",
    consequence: "A valid PLC pulse can still miss the physical product.",
    remedy:
      "Assess physical registration and use a synchronous capture when needed.",
  },
  {
    machine: "web",
    title: "Build a roll",
    problem: "Line speed must stay constant as material transfers.",
    change:
      "Run for 10 s. Change thickness and compare both radii, speeds, inertia and torque.",
    expected:
      "Take-up slows and needs more torque as the roll grows. Unwind speeds up.",
    consequence: "Fixed shaft ratios cannot maintain surface speed.",
    remedy: "Scale both speed and tension torque with measured radius.",
  },
  {
    machine: "web",
    title: "Under-compensated tension",
    problem: "Web tension falls during the production run.",
    change:
      "Run with fixed torque radius, then enable compensation and increase feedback gain.",
    expected:
      "A larger take-up radius yields less tension at fixed torque. Feedback reduces the residual error.",
    consequence: "Low tension can spoil winding quality.",
    remedy: "Combine radius feedforward and measured tension correction.",
    preset: (c) => {
      c.compensate = false;
      c.tensionGain = 0;
      c.thickness = 0.005;
    },
  },
];
export function example(index: number) {
  const task = experiments[index],
    c = configuration(task.machine);
  task.preset?.(c);
  return c;
}
