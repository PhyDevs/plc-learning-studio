# Drive behavior and control engineering

The drive view is a matched-pair experiment inside the Virtual Production Cell. One shared rig supplies the geometry, friction, initial payload, motor characteristics and load schedule. Each side owns a separate mechanical state, encoder history, command lifecycle, clock counters and controller state. Configuration edits restore initial conditions. The command queue, signal loss and external pulse controls act during a run. All examples use illustrative parameters.

## Command and timing

The representative PLC owns requests and state supervision. A separate motion task computes a profile. The drive turns references into motor effort. Other installations may place the profiler and controllers in different devices. The TypeScript model uses generic single requests, without actual network communication, device APIs or ST execution.

| Task | Timing and assumptions |
| --- | --- |
| Scheduler | One integer tick represents 250 µs. A browser callback requests whole batches of ticks. Slower rendering can slow playback without changing the model time step. |
| PLC | 5, 10, 15, 20, 25 or 50 ms. The latest pending request is latched at a scan boundary. Messages take a configurable 0–40 ms. |
| Trajectory | 0.5–8 ms. Analytic segments are sampled and held. Trapezoids collapse to triangles when the maximum speed cannot be reached. S ramps limit jerk within each segment. |
| Position | 1–16 ms. The outer loop turns position error and velocity feedforward into a speed request. |
| Velocity | 0.5–8 ms. A finite difference and filter supply velocity. The loop regulates effort. Native drive examples use this interval to update their separate demand law. |
| Current | 0.25–2 ms. The response is a first-order equivalent. The UI keeps each inner loop at least as fast as its outer loop. |
| Mechanics | 0.25, 0.5 or 1 ms. The solver receives average held effort over the interval. Geometry and mechanical constraints come from the selected fixture. |
| Recorder | One paired sample every 4 ms. Up to 2,400 samples and 12 lifecycle events per drive. Feedback delay uses a separate bounded buffer. Short current transients can alias in the chart. |

At equal times, the scheduler handles PLC sampling and due transport first, then trajectory, sensing, outer-to-inner controller updates and mechanical integration. The display is outside the solver. A single speed step uses the selected controller’s period. The other controller advances for the same elapsed time. The scan clock runs independently of the position, speed, current and mechanical periods.

The stored coordinate is in metres or radians. k is travel per motor radian for rotary input and one for linear direct drive. The screw uses lead/(2π × reduction), a pulley or pinion uses pitch radius/reduction and a table uses 1/reduction. The input effort is N·m or N. The controller normalizes the estimated total inertia to J/k, or uses total moving mass in kg for a linear motor. A mass change at 500 ms assumes the added load is already moving at the same speed. It introduces no collision impulse.

## Controller and motor equations

- The position loop computes v* = clamp(Kx(x* − x̂) + Fv vref). Velocity mode bypasses the position correction. For a position error in metres, Kx in s⁻¹ produces m/s. Limits act on requests. Actual speed also depends on inertia, external forces and effort limits.
- Let eᵥ = v* − v̂. The speed controller uses (Jestimated/k)(Kv eᵥ + Ki ∫eᵥ dt − Kd dv̂/dt). Kv is in s⁻¹, Ki in s⁻² and Kd is dimensionless. Setting Ki and Kd to zero gives P. The integral is stored in effort units and clamped. With anti-windup it stops accumulating further into saturation but can unwind. Derivative acts on the measured speed to avoid a command-step derivative kick.
- Feedforward adds estimated acceleration effort, viscous resistance and optional gravity bias. The estimate can remain fixed while the actual inertia changes. Open mode uses feedforward without speed or position correction. Effort mode holds a signed peak fraction during a commanded move. The speed request and trajectory are not physical speed guarantees.
- A cascade allows the speed loop to request effort from a faster current loop. The current equivalent uses I* = effort/Kt and Inew = I + (I* − I)(1 − exp(−Δt/τ)). Actual effort is Kt I. Current and speed-dependent effort ceilings apply. Above base speed an illustrative constant-power envelope reduces effort inversely with speed. The stepper uses a smooth roll-off instead.
- Normal scalar VFD and stepper strokes do not close a servo position loop. The VFD uses a linearized four-pole torque-slip law, bounded frequency and a current proxy. The stepper surrogate follows a 200-step/rev pulse sequence and loses four-step groups on excessive lag. Equivalent current and net missed steps are teaching quantities. No electromagnetic, electrical phase or PWM calculation is performed.
- Heating follows squared equivalent current relative to rated current with an illustrative 8 s time constant. At a normalized value of one the model limits peak effort to the continuous rating. This is not a winding temperature, permitted duty cycle or thermal protection calculation. Absorbed mechanical energy integrates negative shaft power. Actual DC-link voltage, losses, braking resistor sizing and recovered electrical energy are outside scope.

## Feedback and mechanics

Motor-side sensing rounds equivalent input travel to counts. A downstream scale can instead sample the physical load. Linear scales use counts/m, rotary encoders counts/rev. A seeded generator perturbs position before quantization. Scaling, polarity and delay precede velocity estimation. Velocity filtering has exponential coefficient 1 − exp(−Δt/τ). A single-turn angle repeats every revolution. During operation the simulator assumes a valid volatile turn accumulator. A power cycle invalidates that datum. Incremental feedback needs a new origin too. A calibrated absolute device with valid turns restores its coordinate. There is no electrical encoder protocol model.

Flexible mechanisms have separate motor and load inertia. The link applies spring and damping reactions beyond half the reversal gap. The undamped, engaged mode estimate is √(K(1/M + k²/Jmotor))/(2π) Hz. The controller and mechanical dissipation change the observed response. Static resistance can balance up to 1.25 times the configured sliding friction. A bounded implicit solve prevents reverse acceleration from friction alone. Gravity acts against positive lift travel. Energy and timing assume lumped mechanics, with no cable wind-up, thermal expansion, collisions, saturation of the magnetic circuit or payload slip.

The mechanical solver uses backward Euler for the coupled spring and damping terms. This introduces numerical damping, especially at coarse sampling relative to the mechanical mode. Compare 1 ms and 0.25 ms steps while holding the controller periods fixed. An oscillation that changes materially with solver refinement needs further numerical investigation. A delay-induced oscillation is also not a proof of physical instability on a real machine. Nonfinite states or load-equivalent speeds above the teaching envelope of 25 m/s produce a distinct model-boundary trip. Inputs are range checked at fixture creation. A single advance is bounded to 80,000 ticks.

## Referencing and limitations

A replacement point request brakes the current demand to rest and generates a new stroke. Position and velocity are continuous at the handoff. Acceleration resets at the interruption, so jerk continuity is not promised there. A velocity request can be changed while running. The motion profile ignores achievable torque. Large lag can therefore trip the following-error monitor. Hardware limits use physical travel. Software limits use the reported machine coordinate. All trip holds are ideal.

The switch routine clears an already active switch and searches in the configured direction. It latches the reported position at the switch or at the next motor index. The linear motor has an illustrative 20 mm marker pitch. The resulting offset assigns a coordinate at capture, before stopping distance. Some index searches can reach a travel limit before finding another marker. Absolute mode requires a valid calibrated encoder. Power removal on the lift permits gravity motion during the selected brake application delay. The brake clamps ideally at the end of the delay. The trajectory wait and modeled release delay are independent to expose mismatches. No safety function is implemented.

The recorder estimates 10–90% rise time, positive overshoot relative to stroke, and settling within ±2% with a 0.1 mm or 1 mrad floor and 200 ms dwell. Mean error is shown only when settled. Peak-to-peak ripple and its ratio compare successive 200 ms windows. Disturbance recovery is measured after the 250 ms pulse ends. The time origin is request receipt, excluding the initial PLC and transport wait. Insufficient history, zero-length commands, trips and velocity-only requests can leave metrics unavailable. None of these observations certify stability or suitability for commissioning.

## Reusing a drive in an axis group

The [multi-axis workspace](MULTI_AXIS.md) supplies a sampled reference to each independent drive channel. The optional group port adds encoder bias, bounded speed trim and torque bias upstream of current saturation. A continuous member can dispense with the fixture end stops. The take-up velocity loop has no absolute position trip. The original drive pair still uses its own trajectory, transport and lifecycle whenever this port is absent. Shared loop or plant changes require regression checks in both workspaces.
