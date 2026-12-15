export const blocks = [
  [
    "PLC",
    "Speicherprogrammierbare Steuerung",
    "The cyclic task accepts one pending request at its scan boundary. Transport then delays the delivered command. The PLC owns sequencing and checks status. In a real installation the command can be transferred through process data or a motion runtime.",
  ],
  [
    "Trajectory",
    "Bahnplanung",
    "The motion task integrates bounded acceleration or jerk into reference velocity and position. Here it sits upstream of the drive. Other architectures generate the ramp inside the drive. A legal kinematic profile can still require too much effort.",
  ],
  [
    "Position",
    "Lageregler",
    "The outer P loop requests velocity v* = Kp(x* − x̂) + Fv vref. Position error is measured in m or rad. The gain converts it into speed. A speed clamp limits the request. Velocity mode bypasses the position correction.",
  ],
  [
    "Velocity",
    "Drehzahlregler",
    "The inner loop calculates acceleration correction Kv eᵥ + Ki ∫eᵥ dt − Kd dṽ/dt. Multiply by estimated J/k to get shaft effort, or mover mass for direct thrust. I removes sustained bias. Derivative on measurement avoids setpoint kick but amplifies noise. Effort feedforward adds acceleration, gravity and viscous drag estimates. Conditional integration blocks further winding into an active limit.",
  ],
  [
    "Current",
    "Stromregler",
    "Requested effort divided by the illustrative effort constant gives target current. A first-order closed current response uses I ← I + (I* − I)(1 − exp(−Δt/τ)). Peak effort, current and speed restrict the target. No inverter switching is calculated.",
  ],
  [
    "Motor",
    "Elektromotor",
    "A servo produces τ = Kt I, or F = Kf I on a direct linear motor. Mechanical power is effort times shaft or mover speed. The speed envelope approximates a constant-power region. Current is an equivalent effort-producing signal for the VFD and stepper models.",
  ],
  [
    "Transmission",
    "Kraftübertragung",
    "The reduction and lead or pitch radius give k, the travel per shaft radian. Relative travel beyond the gap compresses the link. A spring and damper transfer force to a second inertia. Its reaction opposes motor acceleration. A direct motor has a single rigid coordinate.",
  ],
  [
    "Load",
    "Last",
    "At the load, M a = Q + Fexternal − Mg − Ffriction, or the angular equivalent. Static friction can balance small forces at rest. The load trace comes from mechanical integration. A separate scale can measure it independently of the motor.",
  ],
  [
    "Position feedback",
    "Positionsrückführung",
    "The sensor rounds motion to counts before scaling and delay. Incorrect polarity turns correction into positive feedback. A single-turn angle repeats each revolution. The online turn accumulator is volatile. A calibrated multi-turn device can restore its coordinate after power returns.",
  ],
  [
    "Speed estimate",
    "Drehzahlschätzung",
    "Speed is derived from successive delayed positions, Δx/Δt, rather than measured directly. The exponential filter reduces count jitter while delaying response. The residual between demand and estimate changes the next effort command.",
  ],
  [
    "Current feedback",
    "Stromrückführung",
    "The current loop is represented by its measured closed-loop pole. Current error decays exponentially between samples. Squared current drives a normalized thermal proxy with an illustrative 8 s time constant. It measures loading, not winding temperature.",
  ],
] as const;
export const electrical = [
  [
    "Rectifier · Gleichrichter",
    "Provides DC from incoming AC. A simple diode input does not export returned shaft energy to the supply.",
  ],
  [
    "DC link · Zwischenkreis",
    "Capacitors buffer energy. Mechanical deceleration can drive energy back toward this bus. The trace integrates negative shaft work only.",
  ],
  [
    "Inverter and PWM · Wechselrichter",
    "A bridge switches the DC bus. Pulse width controls average phase voltage, which changes winding current. The simulation computes an equivalent current instead of switching waveforms.",
  ],
  [
    "Current sensor · Strommessung",
    "A drive estimates torque-producing current from phase measurements. The lab assumes ideal current measurement within a first-order response.",
  ],
  [
    "Dissipation · Bremswiderstand",
    "A braking chopper can dissipate excess DC-link energy as heat. No bus voltage, chopper thresholds or resistor rating are calculated.",
  ],
  [
    "Regenerative supply · Rückspeiseeinheit",
    "An active supply may export energy. Shaft energy absorbed by the motor is an upper bound before motor and converter losses.",
  ],
];
export const commandExample = `// Generic, uncompiled ST-style cyclic excerpt
// Device-specific FB types and axis configuration omitted
Power(Axis := Axis1, Enable := EnableRequest);
Home(Axis := Axis1, Execute := HomeRequest);
Move(Axis := Axis1, Execute := StartEdge AND Referenced,
     Position := Target, Velocity := Speed);
StopAxis(Axis := Axis1, Execute := StopRequest,
         Deceleration := RampDown);
Waiting := Move.Busy AND NOT Move.Error;
Complete := Move.Done AND LoadAligned;`;
