# Commissioning and troubleshooting models

The Commissioning tab is a frontend-only investigation environment. All measurements refer to simulated equipment. No process writes leave the browser. The diagrams, actuator constraints, trips and reset behavior do not establish safe conditions on a physical installation. The lab gives no authority or instructions for work on energized equipment.

## Workflow and evidence

Start with the intended process and identify the physical observation that would falsify a successful command. A tray sensor changing, an axis reporting Done and a product being correctly registered are different claims. Use the checklist to review documentation, configuration, virtual power, sensors, actuators, feedback, sign, scaling, travel bounds, datum, manual motion, dynamics, automatic operation and recovery. Confirm acceptance in a fresh automatic run without overrides.

The 33 authored cases include three electrical cases, three pneumatic cases, eleven drive cases, ten coordination cases, four PLC and AXOpen cases and two communication cases. Each combines the fixture's startup conditions and acceptance measures with a symptom, investigation, two levels of guidance, cause, correction and verification. In independent mode, observe a running fixture and enter an evidence note before revealing the cause. The note is personal and is not graded. The correction removes the preset disturbance. It cannot itself pass the experiment.

The free workspace offers 10 electrical, 11 pneumatic, 15 software, 6 communication, 27 single-drive and 15 group disturbances across applicable fixtures. Select one disturbance at a time. Schedule it after N completed scans, for a duration D and optionally a repeat period P. Zero duration means continuously active. Positive duration with zero period means a single window. Choose P greater than D for separated bursts. A one-shot effect such as a late command, an incorrect reference or a latched trip can outlast the injection. Some faults only become observable on a specific action, such as a warm restart, direction reversal, end-of-travel check or braking.

## Shared execution boundary

| Adapter | Executed model | What the learner sees |
| --- | --- | --- |
| Indexed production line | The Runtime Lab scan and production controller consume a sampled process image. The AXOpen teaching task supplies a work gate. The second step of the teaching sequencer qualifies automatic extension. The line plant integrates held commands in 1 ms increments. | Field geometry, input potential, mapping, sampled bits, calls, timer state, pressure, stroke, position feedback, part transport and inspection exposure. |
| Single axis | The seven [drive fixtures](DRIVE_BEHAVIOR.md) share the channel, trajectory, lifecycle, motor law, quantized feedback and mechanical integrator. The conveyor uses a servo for positioning. Commands enter a delivery queue. | Enable and reference status, control and physical coordinates, current, effort, braking work, heat, feedback polarity, configured versus physical geometry and load. |
| Coordinated system | Each of the eight [groups](MULTI_AXIS.md) retains its member drives, coupling, sequence and process gauges. Each member starts referenced. Control and measurement parameters can differ between axes. | Individual motion, true skew or contour deviation, registration and missed windows, synchronization quality and roll tension. |

Each operator action is associated with a virtual timestamp. The PLC period is selectable from the shared 5–50 ms options. A scan samples the previous field state, executes the controller and advances equipment through the interval. The event list records input sampling at scan start, drive deliveries at their simulated delivery time, and observed state changes and alarms at scan end. Drive updates are summarized by actual current-loop counts per scan. The shared drive runs current and mechanics every 250 µs, speed every 1 ms and position every 2 ms. The signal recorder samples at PLC boundaries and cannot resolve all inner-loop transients.

The line's application variables and simulated device signals are separate. A sourcing PNP output feeds an ideal sinking input with a 15 V threshold and a 0 V reference. An incompatible sinking output cannot source this input. NC inversion is a separate logical effect. An open conductor leaves the receiver low. The schematic uses local training tags, including supply G1, sensor B1, cable W1, terminal X1.1 and input module A1. Voltage and connection states are ideal. There is no circuit solver or electronic protection model.

The 12-bit pressure channel covers 0–800 kPa. The effective chamber model uses gauge force pA, nominal bore 32 mm and 84% effective area for retraction. The flow law uses Q/A capped at 0.8 m/s when pressure force overcomes resistance. Leakage limits effective pressure to 85 kPa during extension. The mechanical stop clips travel to 117 mm. There are no gas transients, valve spool dynamics, impacts or physical damage. A pressure permissive can prevent extension before a valve command is issued.

The remote I/O publisher uses a configurable 5–300 ms update interval, rounded up to scan boundaries. A consumer holds the most recent image. A missing publisher, a delayed packet, an unavailable station and a fresh heartbeat with frozen payload have different consequences. The watchdog uses 180 ms. The intermittent example suppresses updates from 440 to 900 ms of each 900 ms interval. PROFINET and EtherCAT provide real communication services with distinct timing and synchronization. This model simulates neither protocol.

The software adapters alter cyclic service, timing, command arbitration and initial state. The retained-step experiment preserves the preceding step on a warm restart. The nominal startup returns to Feed. The shortened inspection timer has a 40 ms preset in place of the usual 300 ms. A duplicate invocation uses the same scan timestamp. Timing observations come from virtual time. The illustrative ST is nominal reference material and has not been compiled. The AXOpen task and sequencer simulations use the existing lessons at [the pinned upstream revision](https://github.com/Inxton/AXOpen/tree/cfc607c8f7c77992d2e66a1cfa0625af8e6bf902). The embedded Debugging Arena and AxUnit feeder probes illustrate a separate automatic-to-manual regression using the existing TypeScript fixtures.

## Motion assumptions

The drive view models one selected member. Position is in metres or radians, speed in m/s or rad/s, current in A, and effort in N·m or N for the direct linear motor. Motor position uses the equivalent load coordinate. A rotary table has a 100 mm inspection radius. The travel-limit control uses linear travel or arc length at that radius. The software limit rejects out-of-range commands. The hardware-limit disturbance adds an early switch at 130 mm equivalent travel. A separate obstruction imposes an ideal load stop at 45 mm. A missing datum switch or extremely slow search expires after a 1.6 s search interval.

Motor direction changes applied effort. Feedback direction changes the measured sign. Count, ratio and screw lead mismatches change the position conversion without changing the independent load gauge. A different inertia enters the plant while nominal feedforward remains fixed. Mechanical compliance uses the existing two-mass solver. The thermal case initializes the normalized heat proxy above the illustrative trip threshold. The energy case allows 0.004 J of accumulated negative shaft work. Neither is a manufacturer rating or an electrical DC-link calculation.

Group disturbances act on member loads, controllers, encoder offsets, phase and speed relationships, registration offsets and torque compensation. Gearing quality is checked against a separate 1.5 ratio. Cam quality uses the zero-offset table. Winding estimation changes the radius used for rate and torque bias while retaining the geometric plant radius. The adverse tension-feedback example supplies an inverted, bounded measurement based on the prior PLC sample. Its behavior depends on the scan interval. It does not establish a general stability margin.

## Acceptance and restart

| Measurement | Acceptance in the training fixture |
| --- | --- |
| Line | One correct accepted tray, at least 300 ms exposure, no routing errors, within 9 s. |
| Axis | Reach 200 mm within 2 mm, or 2 rad within 0.02 rad, in 4 s. Peak following error at most 5 mm or 0.05 rad. Enabled and referenced. |
| XY, XYZ and gantry | Peak contour error or true skew no greater than 2 mm. Transfer must finish. XYZ must place the part. |
| Electronic gear and cam | Absolute phase error no greater than 0.06 rad after 1.4 s during a 3.2 s observation. |
| Tracker and flying saw | At least one successful output in 4 s, all registered at the physical gauge and no missed window. |
| Winder | Tension within 0.6 N of 6 N after 1.4 s through a 5.5 s observation. |

For a sampling experiment, run the undisturbed tracker or saw at 25 ms and inspect the registered error at each output pulse. At 0.12 m/s the material moves 3 mm per scan. A sampled edge can arrive late enough for the controller to issue a pulse outside the 2 mm product tolerance. Repeat at 5 ms (0.6 mm per scan) without changing the drive gains. The recorded error is the mismatch at the pulse, independent of how far the carriage travels back afterwards.

Group acceptance samples the engineering gauge at scan boundaries. Continuous groups finish the observation window by freezing the snapshot. Use Controlled stop for a deceleration experiment. Any forced scan or manual intervention invalidates automatic acceptance until reset. Line and individual-axis process discrepancies also invalidate acceptance. Momentary saturation alone is diagnostic. A dormant fault outside the recorded interval can leave a passing observation. No test establishes general machine readiness.

Acknowledging an alarm records that the operator saw it. An observed condition can clear on subsequent scans independently. A trip freezes the diagnostic snapshot. Remove the disturbance and acknowledge active alarms before resetting. Reset recreates the fixture, retains parameter choices, clears manual forces and leaves the controller idle. A tripped incremental drive needs enable and reference recovery before a new automatic start. Calibrated absolute axes can recover their reference upon enable. A real production recovery would require separate checks of part state, ownership, tooling, motion and safety. Those checks are outside the lab.

## Recording and deterministic replay

The ring holds up to 1,200 entries, including configuration edits, requests, resets, acknowledgements and scans. Each entry retains its action and immutable post-action state, including PLC and timer memory, pending packet and drive commands, trajectory, feedback buffers, seeded encoder noise, axis mechanics, coordination and alarms. Rewind restores a snapshot. Next and Replay re-execute recorded actions using the original intervals. Editing the past replaces the future. When the ring fills, the oldest retained snapshot becomes the replay origin. The separate comparison retains up to one additional window. Nothing is stored in the course progress database.

Watch displays previous and current values. Select up to six numeric and Boolean channels. The recorder applies the requested minimum spacing to available scan samples and keeps the first threshold crossing even if it falls between selected samples. Cursors measure available timestamps. The comparison overlay aligns on run time. CSV exports the visible selected channels only. A CSV cannot restore a session. Switching cases or leaving the cell discards the investigation.

See [deferred validation](DEFERRED_VALIDATION.md) for the remaining browser, integration, long-run and independent technical review.
