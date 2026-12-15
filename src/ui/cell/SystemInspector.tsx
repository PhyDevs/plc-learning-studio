import { lessons, technology } from "../../content/cell/systems";
import { inputDemand, outputCapacity } from "../../simulation/cell/mechanics";
import { stoppingDistance } from "../../simulation/cell/physics";
import {
  arcScale,
  telemetry,
  type Rig,
  type Station,
  type Stroke,
} from "../../simulation/cell/systems";
import { StructuredText } from "../runtime/Inspector";
import { fmt, Metrics } from "./shared";

export function Readouts({
  rig: p,
  station: s,
  stroke,
}: {
  rig: Rig;
  station: Station;
  stroke: Stroke;
}) {
  const t = telemetry(s, p);
  const linear = p.technology === "linear",
    lift = p.system === "lift";
  const x = p.rotary ? "rad" : "m",
    input = linear ? "N" : "N·m";
  const accel = stroke.acceleration / arcScale(p);
  const cruise = stroke.speed / arcScale(p);
  const k = t.scale;
  return (
    <div className="ms-readouts">
      <Metrics
        items={[
          ["Motor speed", fmt(t.motorSpeed, 2) + (linear ? " m/s" : " rad/s")],
          ["Load speed", fmt(s.load.v, 4) + " " + x + "/s"],
          [
            "Demand → applied",
            fmt(s.required, 3) + " → " + fmt(s.motor.torque, 3) + " " + input,
          ],
          [
            p.rotary ? "Table torque" : "Load force",
            fmt(s.force, 2) + (p.rotary ? " N·m" : " N"),
          ],
          [
            "Position error · load",
            fmt(t.travelError * 1000, 3) + (p.rotary ? " mrad" : " mm"),
          ],
          [
            "Position error · motor",
            fmt(s.motor.error * 1000, 3) + (p.rotary ? " mrad" : " mm"),
          ],
          ["Peak demand", fmt(s.peakDemand, 3) + " " + input],
          ["Peak applied", fmt(s.peak, 3) + " " + input],
        ]}
      />
      <div className="ms-util">
        <span>
          Motor effort · {fmt(s.available, 3)} {input} available
        </span>
        <meter
          aria-label="Fraction of available effort"
          min={0}
          max={1}
          value={Math.abs(s.motor.torque) / s.available}
        />
      </div>
      {p.technology === "induction" && (
        <p>
          VFD · {fmt(s.hz, 2)} Hz now · {fmt(cruise / (Math.PI * k), 2)} Hz for
          requested cruise at zero slip
        </p>
      )}
      {p.technology === "stepper" && (
        <p>Pulse train · {s.missed} net missed steps · 200 full steps/rev</p>
      )}
      {lift && (
        <p>
          {s.brakeMs ? "Holding brake engaged" : "Brake released"} ·{" "}
          {fmt(t.holding, 3)} N·m upward holding estimate ·{" "}
          {fmt(s.generated, 2)} J absorbed at shaft
        </p>
      )}
      <details>
        <summary>Energy, inertia and transmission</summary>
        <Metrics
          items={[
            [
              linear ? "Mover travel" : "Motor angle",
              fmt(t.motorPosition, 3) + (linear ? " m" : " rad"),
            ],
            ["Peak speed", fmt(s.peakSpeed, 3) + " " + x + "/s"],
            ["Acceleration", fmt(s.load.a, 3) + " " + x + "/s²"],
            ["Ideal stop", fmt(stoppingDistance(s.load.v, accel), 5) + " " + x],
            [
              linear ? "Payload" : "Reflected inertia",
              fmt(t.reflected, 7) + (linear ? " kg" : " kg·m²"),
            ],
            [linear ? "Mass ratio" : "Inertia ratio", fmt(t.ratio, 3) + " ∶ 1"],
            ["Mechanical power", fmt(s.power, 2) + " W"],
            ["Kinetic", fmt(t.kinetic, 4) + " J"],
            ["Potential", fmt(t.potential, 4) + " J"],
            ["Elastic", fmt(t.elastic, 6) + " J"],
            [
              "Count quantum",
              fmt(t.quantum * 1e6, 3) + (p.rotary ? " µrad" : " µm"),
            ],
            ["Absorbed work", fmt(s.generated, 4) + " J"],
            [
              "Cruise input speed",
              fmt(cruise / k, 2) + (linear ? " m/s" : " rad/s"),
            ],
            [
              "Ramp onset demand",
              fmt(inputDemand(p, 0, accel), 4) + " " + input,
            ],
          ]}
        />
        <p>
          Ramp estimate uses full positive acceleration from rest, before jerk
          shaping. Stopping distance assumes constant deceleration. Demand is
          the effort for ideal tracking, independent of drive saturation.
        </p>
        {!linear && (
          <p>
            At 100 rad/s input, output speed is{" "}
            <b>
              {fmt(k * 100)} {x}/s
            </b>
            . At 1 N·m applied to the transmission, steady output effort is{" "}
            <b>
              {fmt(outputCapacity(p, 1), 2)} {p.rotary ? "N·m" : "N"}
            </b>{" "}
            before drag.
          </p>
        )}
      </details>
    </div>
  );
}

export function SystemInspector({ p }: { p: Rig }) {
  const item = lessons[p.system],
    motor = technology[p.technology];
  const monitor = p.technology === "stepper" || p.technology === "induction";
  const linear = p.technology === "linear";
  return (
    <div className="vc-panel ms-inspector">
      <div className="vc-row">
        <h3>{item.title}</h3>
        <span className="vc-chip">Simplified dynamics</span>
      </div>
      <p lang="de">DE · {item.de}</p>
      <div className="ms-flow" aria-label="Signal and power path">
        {[
          ["Command", "PLC"],
          ["Electrical", motor.drive],
          ["Effort", motor.name],
          ["Transmission", p.stiffness ? item.parts[0] : "Direct"],
          ["Load", item.parts[2]],
        ].map(([label, name]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{name}</strong>
          </div>
        ))}
      </div>
      <p>
        ↳{" "}
        {p.feedback === "incremental"
          ? "Incremental encoder · Inkrementalgeber"
          : "Absolute encoder · Absolutwertgeber"}{" "}
        → {monitor ? "independent monitor only" : "drive position loop"}.{" "}
        {p.feedback === "incremental"
          ? "After the fixture power cycle the count has no machine datum. Home before resuming."
          : "A calibrated absolute reading restores the machine coordinate when power returns."}{" "}
        The motor reading is scaled to output units. A separate virtual
        instrument measures the actual load.
      </p>
      <div className="ms-info">
        <div>
          <h4>Mechanism & application</h4>
          <p>{item.principle}</p>
          <p>{item.trade}</p>
          <h4>Transmission law</h4>
          <p>{item.equation}</p>
          <h4>Try this diagnosis</h4>
          <p>{item.diagnose}</p>
        </div>
        <div>
          <h4>
            {motor.name} · {motor.drive}
          </h4>
          <p lang="de">{motor.german}</p>
          <p>{motor.field}</p>
          <p>{motor.control}</p>
          <h4>PLC observation · illustrative ST</h4>
          <div className="editor-panel">
            <StructuredText
              code={item.st}
              label={item.title + " integration example"}
            />
          </div>
          <p>
            Uncompiled fragments with example project tags.{" "}
            {linear
              ? "A linear scale measures the mover directly."
              : "The motor may turn many revolutions per load stroke."}{" "}
            Device signals and timing vary by installation.
          </p>
        </div>
      </div>
      <details>
        <summary>Engineering assumptions and equations</summary>
        <p>
          {linear
            ? "The mover and payload share velocity. Mass ratio is payload / mover mass. Mechanical power P = Fv."
            : "For reduction i and scale k, motor angle θ gives equivalent travel u = kθ. Reflected inertia Jref = M k², where M is payload mass or table inertia. Inertia ratio = Jref / Jmotor. Power P = τω. Raising i reduces k and increases available output effort at fixed torque."}
        </p>
        {p.stiffness > 0 && (
          <p>
            The relative displacement u − x crosses half the total backlash b
            before a flank transfers force. The spring and damper act in
            contact. Stiffness K relates force to deformation beyond the gap. A
            lumped damper with nominal damping ratio 0.52 dissipates motion.
            Direct axes use one rigid body.
          </p>
        )}
        <p>
          {linear
            ? "Kinetic energy is ½(mmover + mload)v²."
            : "Ideal demand is Jmotor α + Bω + kQ/η when driving, with output effort Q = M(a + g) for a translation or Jload αload for rotation. During back-driving replace 1/η with η. Kinetic energy is ½Jmotor ω² plus ½M v² at the load."}{" "}
          B is viscous drag. Potential energy uses mgh relative to zero height.
          Spring energy is ½Kδ². Absorbed work integrates negative motor power
          and does not predict recoverable electrical energy.
        </p>
        <p>
          The estimate v²/(2d) assumes immediate constant deceleration. No
          thermal limits, detailed electromagnetics, structural modes, cable
          wind-up, payload slip or certified brake behavior. Trips arrest the
          simulation ideally. Diagrams exaggerate features and the rotor may
          appear to turn backwards at high speed due to display sampling.
        </p>
      </details>
    </div>
  );
}

export function TechnologyTable() {
  return (
    <details className="vc-panel ms-technology">
      <summary>Compare motor and drive technologies</summary>
      <p>
        Drives turn electrical power into controlled phase currents. The PLC
        supplies a motion request and consumes status. The mechanical
        transmission and sensors determine how accurately the load follows it.
      </p>
      <div className="ms-info">
        {Object.values(technology).map((m) => (
          <div key={m.name}>
            <h4>
              {m.name} · {m.drive}
            </h4>
            <p>{m.field}</p>
            <p>{m.control}</p>
          </div>
        ))}
      </div>
      <p>
        A VFD varies output frequency and voltage through a DC link and
        switching bridge. The example uses scalar speed control. Many real VFDs
        also support vector control. A servo drive in these experiments uses
        encoder feedback and idealized current regulation to produce a requested
        torque or thrust.
      </p>
    </details>
  );
}
