import type { System } from "../../simulation/cell/systems";
import type { Technology } from "../../simulation/cell/technologies";
interface Lesson {
  title: string;
  de: string;
  parts: [string, string, string];
  principle: string;
  equation: string;
  trade: string;
  diagnose: string;
  st: string;
}
export const lessons: Record<System, Lesson> = {
  screw: {
    title: "Ball screw axis",
    de: "Kugelgewindetrieb · Spindelsteigung · Kugelmutter",
    parts: ["Screw", "Ball nut", "Slide"],
    principle:
      "A coupling turns a helical race. Balls recirculate through the nut as guides prevent the slide from spinning. The thrust bearing returns the axial reaction to the frame.",
    equation:
      "k = L/(2πi). One motor turn advances the nut by lead L divided by reduction i. For a given torque, thrust rises as lead falls.",
    trade:
      "A stiff, preloaded screw suits a short press feed or optical stage. Long unsupported screws have speed limits from shaft bending. Preload reduces clearance but raises drag.",
    diagnose:
      "Copy the screw into both columns and halve one lead. At the same travel speed that motor must turn twice as fast. Check the torque margin before assuming finer encoder resolution will help.",
    st: "// Compare a separate scale with screw feedback\nScaleError_m := Slide_m - Turns * Lead_m / Ratio;\nInspect := InPosition AND (ABS(ScaleError_m) < 0.0002);",
  },
  belt: {
    title: "Timing belt axis",
    de: "Zahnriemenachse · Riemenscheibe · Vorspannung",
    parts: ["Pulley", "Toothed belt", "Clamp"],
    principle:
      "The pulley teeth engage a tensioned loop. A clamp on one span pulls the guided carriage. Belt stretch stores energy even if the teeth never skip.",
    equation:
      "k = D/(2i), using pitch diameter D. One output turn moves πD. Elastic stretch after clearance is taken up is approximately F/K under steady tension.",
    trade:
      "Low moving mass and long strokes suit packaging transfers. Lower stiffness can increase settling time and reversal error relative to a short screw.",
    diagnose:
      "Reduce stiffness and raise acceleration. Compare the motor reading with carriage travel near a stop. A motor encoder cannot prove that the belt has settled or retained its tooth index.",
    st: "// Require a quiet carriage before handoff\nQuiet(IN := InPosition AND (ABS(CarriageSpeed) < 0.002),\n      PT := T#80ms);\nTransfer := Quiet.Q;",
  },
  rack: {
    title: "Rack and pinion",
    de: "Zahnstangenantrieb · Ritzel · Umkehrspiel",
    parts: ["Pinion", "Rack teeth", "Moving bed"],
    principle:
      "The rotating pinion presses one tooth flank against the straight rack. When torque reverses, the opposite flank may not touch until the pinion moves through the clearance.",
    equation:
      "k = Dpitch/(2i). The full gap is b. Contact begins beyond ±b/2 of relative travel. The load can coast through the gap as torque reverses during braking.",
    trade:
      "Rack sections can be joined for a long gantry. Gear alignment, lubrication and preload affect repeatability at joints and reversals.",
    diagnose:
      "Use 4 mm of exaggerated clearance. Run out and return. Check load error even when motor error is nearly zero. Repeat at zero gap to isolate the mechanical contribution.",
    st: "// A motor-side Done is insufficient for this fixture\nBedError_m := Target_m - BedScale_m;\nAligned := Done AND (ABS(BedError_m) < 0.0005);",
  },
  lift: {
    title: "Vertical lift",
    de: "Hubachse · Haltebremse · Gewichtsausgleich · Rückspeisung",
    parts: ["Drum", "Cable", "Lift carriage"],
    principle:
      "The motor turns a constant-radius drum through a reducer. The ideal holding brake carries the stationary load when power is removed. An 80 ms release precedes the first powered move. The model starts with a gravity-preloaded link.",
    equation:
      "k = D/(2i). Ideal static torque is mgk. Upward drive demand at low speed is mgk/η. Downward, gravity can return ηmgk to the shaft before viscous losses. Potential energy changes by mgΔh.",
    trade:
      "Gravity compensation supplies an effort bias even when position error is zero. A brake holds without sustained motor current. It does not replace controlled deceleration. Actual brake timing and sizing require separate analysis.",
    diagnose:
      "Lift, then return to zero. Look for negative shaft power and compare returned work with the change in potential energy. Turn compensation off to observe sag. A drive can dissipate returned energy instead of feeding the mains.",
    st: "// Status observation only, no brake control\nHoldDemand_Nm := Mass_kg * Gravity * Radius_m / Ratio;\nAbsorbing := (Torque_Nm * Speed_rad_s) < 0.0;",
  },
  table: {
    title: "Rotary indexing table",
    de: "Rundschalttisch · Massenträgheitsmoment · Teilung",
    parts: ["Hub", "Bearing", "Fixture plate"],
    principle:
      "An annular rotor can directly turn the plate. A geared alternative uses a faster, smaller motor. The bearing supports the fixtures. The encoder observes the motor, upstream of any reducer.",
    equation:
      "k = 1/i, θplate = kθmotor. At the 0.10 m witness radius, s = 0.10 θplate. A point mass adds mr² to plate inertia. A quarter turn spans about 0.157 m.",
    trade:
      "A torque motor removes gear clearance and transmission loss. It must supply full load torque at low speed. A reducer trades motor speed for torque and adds compliance.",
    diagnose:
      "Select a table on each side. Compare the torque motor with a geared servo at the same plate inertia. An uneven load distribution can change inertia even when total mass stays fixed.",
    st: "// Arc length to absolute index angle\nTarget_rad := Travel_m / Radius_m;\nAtIndex := ABS(Plate_rad - Target_rad) < 0.001;",
  },
  conveyor: {
    title: "Variable-speed conveyor",
    de: "Förderband · Frequenzumrichter · Schlupf · Antriebstrommel",
    parts: ["Drum", "Belt span", "Carrier"],
    principle:
      "A variable-frequency drive sets the rotating field speed. The rotor needs slip to produce torque. A reduction drives the drum and the belt carries the payload. This bench assumes traction at the drum.",
    equation:
      "For four poles, ωsync = πf. The VFD follows the requested speed through f = v/(πk), clipped at the selected frequency. Load and motor drag increase slip. No final position correction is applied.",
    trade:
      "A VFD suits continuous transport. A timed speed ramp cannot guarantee carrier registration. Replace the simulated induction motor with a servo to investigate indexing with position correction.",
    diagnose:
      "Try a 10 Hz ceiling on the standard stroke. Compare the final error with 42 Hz. The line uses a simpler fixed-slip model. The bench computes demand-dependent slip and shows why a downstream sensor matters.",
    st: "// Monitor transport through a measured distance\nTravel_m := DrumTurns * Diameter_m * 3.141593;\nLate := WindowExpired AND NOT AtExit;",
  },
  linear: {
    title: "Direct linear motor",
    de: "Linearmotor · Primärteil · Magnetbahn · Linearmaßstab",
    parts: ["Magnet track", "Coil pack", "Mover"],
    principle:
      "The motor is unrolled along the track. Energized windings interact with the magnet array to produce thrust directly. A linear scale measures travel and separate guides carry lateral loads.",
    equation:
      "F = (mmover + mload)a + bv. P = Fv. The scale reports counts per metre. No fictitious shaft, reduction, rotational inertia or torque conversion is used.",
    trade:
      "Direct force removes screw and belt compliance, useful for rapid inspection stages. The motor must overcome the entire disturbance force. Magnetic attraction, cooling and cable routing still matter.",
    diagnose:
      "Lower the force ceiling or add payload. Compare required and actual thrust during acceleration. A shortfall creates following error even with perfect mechanical transmission.",
    st: "// Estimate required thrust before clipping\nForce_N := (Mover_kg + Payload_kg) * Accel_m_s2\n           + Drag_Ns_m * Speed_m_s;\nAtLimit := ABS(Force_N) > MaxForce_N;",
  },
};
export const technology: Record<
  Technology,
  {
    name: string;
    german: string;
    drive: string;
    field: string;
    control: string;
  }
> = {
  servo: {
    german: "Permanentmagnet-Synchronmotor · Servoregler",
    name: "PM synchronous servo",
    drive: "Servo drive",
    field:
      "Stator current creates a rotating field locked to a permanent-magnet rotor. The drive uses rotor feedback for commutation. Torque is approximately proportional to torque-producing current.",
    control:
      "The position loop trims predicted torque using encoder error and ideal velocity. The torque ceiling falls above 310 rad/s. Precision pick-and-place depends on both feedback and transmission stiffness.",
  },
  induction: {
    german: "Asynchronmotor · Frequenzumrichter",
    name: "AC induction motor",
    drive: "VFD",
    field:
      "A rotating stator field induces current in a cage rotor. In the linear slip approximation, torque rises with the difference between field and shaft speed, limited by available torque.",
    control:
      "Scalar frequency control here needs no position encoder. The displayed encoder is an observer. The model reaches rated torque at the slip speed corresponding to 4% of 50 Hz synchronous speed. Useful for fans and conveyors.",
  },
  stepper: {
    german: "Schrittmotor · Schrittmotorendstufe",
    name: "Stepper motor",
    drive: "Pulse driver",
    field:
      "Switched phase currents attract a toothed rotor to discrete field positions. This example uses 200 full steps per revolution. A simple synchronizing response represents following the pulse train.",
    control:
      "Speed follows pulse rate while synchronized. Torque capability falls with speed. The model drops groups of four steps beyond a four-step lag. The observer encoder cannot correct this. Small feeders can tolerate open-loop control when torque margin is sufficient.",
  },
  linear: {
    german: "Linearmotor · Wegmesssystem",
    name: "Linear motor",
    drive: "Linear servo drive",
    field:
      "Sequential phase currents move a magnetic field along the track. Force replaces shaft torque. The drive uses a linear scale for position feedback and commutation.",
    control:
      "The thrust ceiling falls above 1.2 m/s in this approximation. Scale resolution and structural rigidity limit accuracy. High-speed metrology stages avoid backlash from rotational conversions.",
  },
  torque: {
    german: "Torquemotor · Direktantrieb",
    name: "Torque motor",
    drive: "Servo drive",
    field:
      "A large-diameter permanent-magnet rotor produces high torque at low shaft speed. Direct coupling places the encoder on the table axis.",
    control:
      "The drive regulates position using feedback. The torque ceiling falls above 8 rad/s. Direct indexing eliminates reducer clearance, but load inertia appears in full at the motor.",
  },
};
