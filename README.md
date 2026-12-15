# PLC Learning Studio

A frontend-only training environment for software engineers moving into PLC development and SIMATIC AX. Use an input sequence, a scan trace and a measurable output to explain each result. The application never connects to a controller, a shell, a registry or a Siemens test runtime.

| Module | What to investigate |
| --- | --- |
| PLC Runtime Lab | Sample field inputs, step through a scan, inspect timers, compare task order and warm-start a controller model. |
| SIMATIC AX Lab | Explore a project, inspect catalog constraints, repair a failed restore and follow a simulated build and deployment. |
| Debugging Arena | Reproduce an incident, compare the original and trial traces, choose a cause and validate a controlled change. |
| AxUnit Lab | Run cases separately and together, inject defects and identify which sequence or assertion exposes them. |
| AXOpen Lab | Run ten simulations, follow 22 additional source walkthroughs and use the coverage dashboard to compare ST implementations across 31 libraries. |
| Virtual Production Cell | Operate an indexed production line, diagnose virtual I/O and compare commanded motion with physical feedback. |

For a first exercise, open **PLC Runtime Lab → Think in scan cycles**. Toggle the box sensor while paused. Compare the live switch with the watch, advance one scan and select the preceding scan in the timing diagram.

## Following the learning path

Choose **Start lesson** or **Show path** on the dashboard. The eight stages interleave five lesson modules. The sixth module, Virtual Production Cell, offers ungraded practice outside the path. **Next on path** follows the teaching order. For example, after execution order, diagnose the occupied transfer lane in Debugging Arena before working on variable lifetime. Opening a module or using its lesson picker switches to browsing in module order.

Expand **Design & connections** in a lesson for a short independent design assignment, prerequisites and related applications. Compare a one-branch CASE dispatch with AxoSequencer’s ordered gates, or take an instance lifetime problem to the AxUnit fixture. The recommendation below a lesson can take you back to an unmet prerequisite. The dashboard starts with the earliest remaining lesson whose prerequisites are covered. When all lessons have been read or demonstrated it returns to outstanding checks.

The dashboard counts three kinds of evidence independently.

| Record | What earns it |
| --- | --- |
| Read | Choose **Mark read**. Undoing this mark keeps exercise evidence. |
| Practiced | Submit a scan prediction or source trace, reach a workflow checkpoint, validate a diagnosis or execute a simulated test. A failed attempt can count as practice. |
| Demonstrated | Meet the specific check in the table below. This includes practice credit. It does not certify general proficiency. |

| Module | Check |
| --- | --- |
| PLC Runtime Lab | Predict both observations, replay from reset and check the recorded scans. Replay replaces the live trace. |
| SIMATIC AX Lab | Reach the guided workflow outcomes in order, including any blocked stage before repair. Select the file or generated directory that supports the result and choose **Check project evidence**. The comparison workspace is independent. |
| Debugging Arena | Select a supported cause and validate a change against every recorded case. |
| AxUnit Lab | Expose a defect, disable it and pass the entire corrected suite with the same parameter. An automatically displayed example provides no credit. |
| AXOpen Lab | For simulations use **Simulation → Predict & replay**. For source readings, identify the relevant passage and predict the result of a paper trace. The roadmap is reading only. |

There are 77 reading marks and 76 checks. Path coverage counts each lesson once when read or demonstrated. Per-lesson checkmarks in the sidebar indicate path coverage. Pending diagnoses and partial terminal workflows stay in the current session. A declaration has no independent progress record.

## Virtual Production Cell

Open the sixth dashboard card or sidebar entry. No extra software or network access is required. The line, motion bench, system comparison, drive lab, multi-axis lab and commissioning workspace keep separate, temporary experiments. Changing views suspends the inactive clock. Leaving the module discards the experiments without modifying the existing 77 lesson records.

### Run a batch

1. Choose **Start** in Automatic. Follow one carrier from the infeed stop through pneumatic transfer, positioning, optical inspection and the diverter. The feeder introduces one carrier at a time. Every third carrier is defective. Compare two accepted carriers with the first reject.
2. Pause on **Index**. Compare the field drawing with **I/O & trace**. The input image at the start of the selected scan predates the physical response in the drawing. **Controller ST** shows the read-only, uncompiled equivalent of the TypeScript sequence. The highlighted CASE arm is the one executed on the latest active automatic scan. Step holds the next state.
3. For single scans from rest, set **Run request** and choose **1 scan**. **Stop** removes the run request and executes one scan with outputs off. Belts can coast, the pusher can retract and the positioning drive can finish an accepted move and return to park while the simulation clock plays. **Pause** freezes virtual time. Neither control represents a hardware stop function.
4. Switch to **Manual** to start with a fresh line. Set individual output requests and advance scans. Use **Physics** to vary regulated pressure, bore, resistance, chamber flow and belt frequency. **Faults** introduces a blocked belt, a blind beam, stage jam, supply loss or a withdrawn operating permit. A stage trip needs a line reset. **Reset** clears all products, counts, requests and injected conditions and restores nominal settings.
5. Select equipment in the drawing or choose from the inspector. Use + and − to zoom, drag to pan and fit to recenter. The layout is schematic. Stroke and route illustrations are scaled separately.

### Try a motion experiment

Open **Motion bench**, issue **MC_Power**, **MC_Home**, then **MC_MoveAbsolute**. These are PLCopen-inspired single requests. Each executes one scan. Playback normally continues until Done or Error. Choose **Step commands** for single scans. Compare demand, actual plant position, speed, acceleration, motor torque and following error. The encoder reading is quantized. Use **MC_MoveRelative** to explore accumulated travel and **MC_MoveVelocity** followed by **MC_Stop** to compare ideal and observed stopping distance. **MC_Reset** clears a trip after its cause is removed, then enable and home again.

Try the same trip with a trapezoid and a jerk-limited S-curve. With a fixed profile, raise the load or reduce available torque. Track the point where correction saturates and position error grows. Change axis type to reset between linear metres and rotary radians. Each new trajectory starts a trace. Stop extends it. Up to 1,600 readings are retained. The horizontal axis advances by scan, with sample time shown at the cursor. Compare with **AxoDrive** in AXOpen Lab, where feedback is supplied manually, and the hardware mapping exercise in SIMATIC AX Lab.

### Compare industrial motion systems

Open **Virtual Production Cell → Compare systems** for two independent, pre-referenced fixtures on a common scan clock. You can also start a new comparison with the production line’s VFD frequency ceiling or the basic bench’s motor, load and gearing settings. These shortcuts replace the current comparison and leave the source experiment intact. Choose **Run stroke**, then **Return**. Use **Step commands** and **1 scan** to inspect a transition. **Reset** repositions both systems while keeping the configuration. Changing a drive or mechanical parameter also repositions both fixtures.

| System | Experiment |
| --- | --- |
| Ball screw | Copy across both sides and halve one lead. Compare the speed required at the motor and thrust available per unit torque. |
| Timing belt | Reduce stiffness and compare the load with the encoder at the end of an acceleration ramp. |
| Rack and pinion | Introduce a reversal gap. Check load error after the return even if motor tracking looks correct. |
| Vertical lift | Compare holding demand with and without gravity feedforward. Watch the brake delay and the sign of shaft power when lowering. |
| Rotary indexing table | Compare a direct torque motor with a geared servo at the same plate inertia. The 0.10 m witness radius converts the common travel request to radians. |
| Variable-speed conveyor | Lower the VFD ceiling to 10 Hz. Compare registration with a servo-driven drum. Frequency and shaft speed can diverge under load. |
| Direct linear motor | Vary mover mass and thrust. Compare force in N against the shaft torque required by a screw for the same path. |

Select **Inspect A** or **Inspect B** for the mechanical diagram key, drive and feedback path, example ST and diagnostic exercise. The shared plots compare load travel, velocity, acceleration, error and power. Select a single drive for its demand, feedback and effort traces. Power off and on to compare incremental and calibrated absolute sensing, then select **Home** to re-establish any lost reference. The experiments assume a known datum and do not implement a physical homing sequence.

#### Physical assumptions for the comparison

- The existing motion command and profile planner supplies a demand every simulated millisecond. Both stations use the same nominal stroke in metres. The lift delays its trajectory for 80 ms while its ideal holding brake releases. A stop during release cancels the demand. A completed command describes the motor or pulse/speed request. Verify the load independently.
- For a rotary input let k denote output travel per motor radian. A screw uses lead/(2πi), a drum or pinion uses pitch radius/i, and a table uses 1/i, where i is motor turns per output turn. The reflected inertia is M k² with M in kg or kg·m² as appropriate. For direct linear motion use moving masses and thrust. For direct torque drive add rotor and plate inertia without reduction.
- A two-inertia model integrates the reflected motor coordinate and physical load separately with an implicit spring and damper, backlash at both flanks, viscous motor drag and directional efficiency. Ideal tracking effort includes motor inertia and drag plus kQ/η in motoring and kQη in back-driving for load effort Q. A direct drive uses a single rigid coordinate. No gear train inertia beyond the configured values, structural modes or detailed friction curve are included.
- Servo drives approximate torque or thrust control with speed-dependent ceilings, feedforward and motor-side feedback. A stepper surrogate follows 200 full steps per turn with a simplified loss-of-synchronism rule. The induction drive uses a four-pole linearized torque-slip relation and a clipped frequency reference. Stepper and VFD encoder readings are observations during normal strokes. Shared position scaling does not imply a position loop on those drives.
- Gravity uses the selected acceleration in m/s². Energy includes kinetic, elastic and gravitational terms. The lift starts under static preload. Negative shaft work is energy absorbed mechanically. Actual electrical regeneration, power electronics, thermal behavior, a real brake, safe stops and commissioning are outside this model. Shaft animation can alias at high speed. Read the numeric traces for direction and speed. These are teaching experiments only.

### Drive Behavior and Control Engineering Lab

Open **Virtual Production Cell → Drive behavior** or use **New drive experiment** on a fixture in **Compare systems**. The drive lab reuses the mechanism and creates two copies for controller experiments. Its setup and history stay local to the workspace. Switching views suspends playback. Opening a new fixture replaces the previous drive experiment.

1. Choose **Feedforward and tracking** and **Run A / B**. Change the plot to **Following**, then **Overlay A / B**. Compare the cruise error with the ramp error. Select **Loop inspector** to trace the delivered PLC request through the trajectory, controllers, shaft, transmission and load. Select a block or feedback path to inspect live signals.
2. Select **Drive B → Tune** to change gains, control mode, feedforward, filtering, delay, current response or encoder configuration. **Plant & drive** holds shared geometry, loading, ratings, mechanics, profile limits and homing. Parameter edits reset both fixtures. Replay to compare against the untouched controller. The mechanism and motor menus load a fresh custom setup.
3. For an interruption, start a move, change the target or speed and **Queue** a new command. The PLC takes the pending request on its next scan. Play, advance one scan or advance one velocity update. A replacement point request decelerates before moving toward the new coordinate. **Stop motion** requests a ramp. **Pause** freezes time. **Reset** reinitializes the fixture and preserves settings. **Run A / B** starts a fresh absolute stroke and pauses after a review interval.
4. Try **Windup and recovery**, **Damping and resonance** and **Switch and index homing**. Use **Lifecycle** for state transitions, generic ST and related lessons. **Motor & power** shows a live effort-speed envelope, thermal proxy and absorbed shaft work. The circuits are conceptual.

The 21 guided experiments use measured trajectories. The servo example uses an outer position P loop, a velocity PI loop with optional derivative on measurement and a first-order current response. Scalar induction and pulse-driven stepper examples use separate effort laws. This representative teaching architecture does not reproduce vendor firmware or certified PLCopen blocks. See [Drive simulation notes](docs/DRIVE_BEHAVIOR.md) for units, equations, simulation limits and numerical assumptions.

### Advanced motion control and multi-axis coordination

Open **Virtual Production Cell → Multi-axis motion**. The eight systems use the same encoders, cascaded regulators, motor limits and mechanical integration as Drive behavior. The 17 experiment presets are ungraded. They do not change lesson progress.

1. Run **Contour or endpoint?** on the XY stage. Use **Keep trace & try line** and play again. Compare the previous contour with the new trace, individual finish times and peak deviation. Try the circle with a restrictive Y limit or overlap the transfer with Z lift in XYZ pick and place.
2. Select a carriage on the dual-drive gantry. Vary one drive’s gain, delay, current, inertia or encoder bias. Compare the physical beam with the encoder difference. In electronic gearing try reversing the ratio, releasing and re-engaging. In the cam editor change the rise angle, knot heights, interpolation, phase or periodicity.
3. In the flying saw and conveyor tracker, watch registration pulses, missed windows and actual alignment. On the winder compare the roll diameters, inertia, tension and required torque bias with compensation on and off.
4. **Play** runs whole PLC scans. **1 scan** pauses and advances once. **Stop group** or **Trip** accepts the request for one scan and pauses. Continue scanning to inspect the ramp. **Reset** keeps your setup and recreates the fixture. **Restore preset** returns to the original experiment. Selecting another setup, geometry or operating mode resets the machine. Group command adjustments can be made during travel.

The simulations execute in TypeScript. ST snippets are illustrative and uncompiled. Review [coordination methods and limits](docs/MULTI_AXIS.md) and [outstanding validation](docs/DEFERRED_VALIDATION.md) before interpreting results.

### Industrial commissioning and troubleshooting

Open **Virtual Production Cell → Commissioning**. The workspace shares the line, all seven single-axis fixtures and all eight coordinated systems. There are 33 guided investigations, including 21 focused on drives and coordinated motion. **Free commissioning** offers 84 injection types across compatible fixtures, one scheduled condition at a time. The 14-step checklist is a private review aid within the workspace. It does not award lesson progress.

1. Start with **The tray waits at the stop**. Choose **Start automatic**, then pause when the tray arrives. Under **Signal path**, follow the physical sensor through the terminal and input module. Compare the field and PLC values in **Watch**. **Independent investigation** withholds the preset and explanation until you operate the fixture and record an observation.
2. Select up to six signals in **Watch**. In **Recorder**, set a crossing threshold, zoom the time window, compare cursors and export the visible samples as CSV. Use **Events** to restore the scan associated with a transition or alarm. **Replay** recomputes retained actions. An edit from a past snapshot starts a new branch.
3. Save a comparison before the correction. Acknowledge any trip, remove the simulated cause, restore the fixture and start a new automatic run. A single drive may need **Enable** and **Home** first. A reset does not request movement. Check the independent acceptance result and the stored overlay.
4. To investigate a member alone, choose the fixture and select **Manual** after the applicable startup checks. **Controlled stop** requests deceleration or removes line commands. **Pause** freezes virtual time. The nominal controller excerpts and related Runtime, Arena, AXOpen and AxUnit exercises are in **Machine file**.

The lab is for simulated equipment only. The cabinet, fieldbus, pneumatic, thermal and recovery models are deliberately limited. See [commissioning model notes](docs/COMMISSIONING.md) and [deferred validation](docs/DEFERRED_VALIDATION.md). There are no live electrical procedures, genuine PLC communication or certified safety functions.

### Model boundary

The 37 equipment guides include German terms, functional diagrams, integration fragments and diagnostic experiments. **Dynamic** means the model evolves in virtual time. **Functional** means selected signal or conversion rules are present. **Reference** means educational context only.

- The two belts use a four-pole induction motor approximation with constant slip, first-order speed response, gearing and no-slip transport up to ideal stops. Single- and double-acting cylinders, 3/2 and 5/2 valves, solenoids, supply, regulator, restriction and end switches use gauge pressure, ideal piston area, threshold resistance and limited flow. The diverter commits at a fixed crossing. No collisions, leakage, valve spool dynamics or image processing are modeled.
- The basic motion bench and production line servo use motor and reflected load inertia, viscous resistance, an ideal gearbox and screw, encoder quantization, acceleration feedforward, optional feedback and torque saturation. Use SI units internally. Linear scale is lead/(2π × ratio) metres per motor radian. Rotary scale is 1/ratio. The feedback loop integrates in 1 ms increments. Homing seeks a known zero. Stop replans from demand velocity and resets initial acceleration. A fault or power removal on the bench applies an ideal hold. Backlash, gravity, speed envelopes and a functional lift brake belong to the comparison model above. No fieldbus delay or physical brake dynamics are simulated.
- Sampled digital and analogue channels include proximity and beam signals, a 12-bit pressure channel, cylinder limits and axis feedback. The supply and run permit are availability flags. Stepper motors and holding brakes have simplified functional examples in Compare systems. Linear guides, flexible couplings, capacitive sensing, relays/contactors, motor protection and emergency-stop concepts remain references. No safety functions are implemented. The line can resume with Run held when a permit returns.
- These simplified teaching models do not provide industrial sizing, safe motion, commissioning, ST interpretation, certified PLCopen implementation or hardware connectivity. See [deferred validation](docs/DEFERRED_VALIDATION.md) before treating this milestone as release-ready.

## AXOpen Lab

The [AXOpen curriculum](docs/AXOPEN_CURRICULUM.md) maps 17 topics. Start in the component explorer and select **Open AxoObject lesson**. Follow the prerequisites through context, tasks, sequencing, steps, components and messaging. The lesson picker also opens each lesson directly. Select a coverage count to filter the declarations, then search by name, namespace or topic. The [machine-readable inventory](docs/axopen-components.json) is a static asset loaded when the module opens. It includes the source commit and MIT notice from [Inxton/AXOpen](https://github.com/Inxton/AXOpen/tree/cfc607c8f7c77992d2e66a1cfa0625af8e6bf902). Copyright (c) 2022 MTS spol. s r.o. and Contributors. See the [license](docs/AXOPEN_LICENSE.txt).

The coverage dashboard describes the available material. Personal progress tracks the 33 lesson IDs separately. In a core lesson, select **Source walkthrough** to follow a method at its original line numbers. Use **Usage** to compare the caller with ST assertions. The **Build your own** section includes a short paper exercise.

Each of the ten interactive lessons has two activities.

- **Simulation** shares the Runtime Lab clock, controls, watch and trace. Each method button advances one scan and pauses. Switches remain set across scans. Try **AxoCylinder** with both sensors low. Press **MoveOut**, then **SuspendMoveToOutWhile** and **Step**. Watch the output return when suspension expires. Set **OutSensor** and step again. Compare the effect of **Restore** and **Stop** on the output. Select a past scan to inspect the order of calls.
- **Reconstruct** starts with a naive ST block. Inspect a failing case and apply each repair to rerun the same three cases. **Compare in AxUnit Lab** opens the final version for that component. Inject the defect to bring back the first repair and diagnose the remaining failure.

The browser runs predefined TypeScript models of selected branches. The studio does not compile or execute AXOpen ST. Device feedback is supplied by the learner. The [practice guide](docs/AXOPEN_CURRICULUM.md#interactive-practice) explains the scope of each model and its source evidence.

The lesson headers and guides live in [src/content/axopen](src/content/axopen). Each guide identifies exact excerpts from a separate pinned checkout. The [reproduction instructions](docs/AXOPEN_CURRICULUM.md#registry-and-reproduction) include a source comparison command. Normal builds and browser tests use the checked-in excerpts and require neither that checkout nor Siemens tooling.

### Source readings and review

The pin is `cfc607c8f7c77992d2e66a1cfa0625af8e6bf902`. The [coverage guide](docs/AXOPEN_CURRICULUM.md#coverage-and-source-walkthroughs) explains how the 545 declarations are classified. Try **OffDelayTimer** and compare the fixture’s two low observations with a visit one second after the falling edge. Then search **AxoInsight** and compare the namespaces and trigger branches of the two adapters. The 500 reference-only entries include 125 annotated short readings and 375 supporting declarations. Eight template declarations and five empty classes are marked **Not yet covered**.

To check the pin and compare it with a candidate, first install dependencies and use a separate clean [AXOpen checkout](docs/AXOPEN_CURRICULUM.md#registry-and-reproduction). The commands below fetch Git objects without switching the checkout or rewriting the course.

```sh
npm run axopen:verify -- "$reference"
git -C "$reference" fetch origin HEAD
npm run --silent axopen:review -- "$reference" FETCH_HEAD > /tmp/axopen-review.json
```

Open **AXOpen Lab → Browse coverage → Compare upstream revisions** and select that file. Filter the flagged declarations and open a lesson to see why it needs review. Flags stay in memory while the module is open. The browser does not fetch upstream code. A report never changes lesson text, completion records or the verified pin. Inspect unmapped files, including new declarations, manually. See the [review procedure](docs/AXOPEN_CURRICULUM.md#review-an-upstream-change) before adopting another revision.

## Local development

Use Node.js 24 and npm. From the repository root, install the locked dependency tree and start Vite.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The dashboard, sidebar and lesson picker navigate inside one document. The application stores theme and three sets of lesson IDs in browser localStorage under `plc-studio-v1`. The version 1 schema reads legacy version 0 manual completions as reading marks. Previously solved Arena incidents retain demonstration credit. The next progress or theme change saves the migrated record. A new origin or browser profile has separate progress. The store ignores corrupt records, duplicate IDs and unknown lessons. If access fails, the dashboard warns that changes will last only for the current page session. Inputs, terminal history, test selections and current simulations stay in memory.

### Checks

| Command | Scope |
| --- | --- |
| `npm run lint` | ESLint for TypeScript, React hooks and project configuration |
| `npm run typecheck` | Strict TypeScript checks without emitting files |
| `npm test` | Vitest engine, content and regression tests |
| `npm run build` | Type checking and a production Vite build into `dist/` |
| `npm run preview` | Serve the existing production bundle locally |
| `npm run test:browser` | Playwright smoke tests against the built application |
| `npm run check` | Local quality checks, build and browser tests in order |

Install a Chromium browser before running the browser suite. On a Linux runner that also needs system libraries, use `npx playwright install --with-deps chromium`.

```sh
npx playwright install chromium
npm run check
```

For an existing system Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its absolute executable path. The suite starts its own preview server on port 4173 at `/plc-learning-studio/`. Stop any local preview using that port first. Rebuild before running `npm run test:browser` on its own to avoid testing stale output. Playwright retains traces of failures under `test-results/`. Use `npx playwright show-trace <path-to-trace.zip>` to inspect one.

## Architecture

- **Virtual cell** — `src/simulation/cell/io.ts` defines the typed controller boundary. `controller.ts` adapts the Runtime Lab clock, sampled booleans, memory and TON. `machine.ts` sequences input sampling, controller execution, publication and physical integration. `equipment.ts`, `plant.ts`, `physics.ts` and `motion.ts` model the equipment. `bench.ts` records independent drive experiments. The drive lab in `src/simulation/cell/drive` adds deterministic multirate scheduling, controller state, feedback, lifecycle and response metrics. The shared diagnostic session in `src/simulation/cell/commission` records state, actions, alarms and measured acceptance across the three equipment adapters. The group lab in `src/simulation/cell/group` plans common paths, coordinates measured masters and applies coupled loads through the same drive step. The comparison extends the same geometry, axis commands and profiles with `mechanics.ts` for two-body dynamics, `technologies.ts` for motors and drives, `systems.ts` for fixtures and `comparison.ts` for paired recordings. `src/content/cell` holds the controller listing and teaching guides. The lazy-loaded SVG workspace in `src/ui/cell` schedules whole scans and renders snapshots.
- **Shell and progress** — `src/main.tsx` renders the dashboard and active workspace. `src/store.ts` owns Zustand persistence. `src/model.ts` defines shared contracts. `src/content/labs.ts` registers the five lesson modules and the separate cell workspace.
- **Teaching order** — `src/content/path.ts` holds the prerequisite graph, cross-links and instructor assignments. `src/learning.ts` selects recommendations and normalizes progress. `src/content/predictions.ts`, `src/content/checkpoints.ts` and `src/content/axopen/observations.ts` define the scan predictions, workflow checks and pinned paper traces.
- **Simulation** — `src/simulation/runtime.ts` supplies `createRuntime` and `runExample`. A program maps the sampled image and previous memory to new memory, ordered steps and any mid-scan field change. The runner records frames and advances the logical clock. `programs.ts`, `scan.ts` and `timer.ts` implement controller behavior. React owns playback scheduling.
- **AXOpen** — `src/simulation/axopen/` implements the cyclic programs and the three revisions of each teaching block. `src/content/axopen/` holds source guides, experiments, reference diagrams, ST examples and test cases. `src/ui/axopen/Practice.tsx` reuses the runtime controls and AxUnit assertion viewer.
- **Project model** — `src/simulation/ax/workspace.ts` models a finite set of projects, commands and state transitions. `src/content/ax/` contains versioned references and generates project excerpts from that state.
- **Investigations and testing** — `src/simulation/arena.ts` and `arenaAx.ts` evaluate trial changes against recorded cases. `src/simulation/axunit.ts` runs typed test plans. The example code in `src/content/axunit/` and the runner share the same call sequences and expected results. `src/simulation/stations.ts` defines the common station behaviors. `src/content/stations.ts` holds the corresponding ST excerpts.
- **Presentation** — `src/ui/` contains module-specific React panels plus shared controls, code listings, watch tables and timing diagrams. Tailwind and theme variables in `src/style.css` provide shared styles.
- **Tests** — keep deterministic Vitest tests beside their engines and user workflows in `e2e/*.pw.ts`. Browser tests exercise the production bundle without Siemens software or a PLC. They cover control behavior, navigation, progress, all incidents, injected defects and a phone viewport. Cell workflows exercise clock suspension, XY path accuracy, cam editing, troubleshooting, CSV export and replay. Automated axe checks sample the dashboard and five lesson modules in both themes and the commissioning view at phone width. They complement manual keyboard and screen reader checks.

## Contributing a lesson

1. Choose an existing module and an industrial failure, transition or tool decision. Name the expected behavior and the observation that distinguishes it from a plausible alternative. Keep a stable, globally unique lesson ID because saved progress depends on it. Insert it once in the learning path after its prerequisites. Write a design assignment for another machine or operating condition, define the evidence of understanding and cover both a failed attempt and success.
2. Add the concept, experiment and explanation to the appropriate content file. Define the starting state and the smallest reproducible input sequence. Specify what a learner should change and why the result may be surprising.
3. For a runtime lesson, add the matching program in `src/simulation/programs.ts` and example in `src/content/runtime.ts`. Ensure every signal is present in the input image or frame values. Keep the read-only ST and executable TypeScript in step.
4. For AX, check the exact package, command, field and release against a versioned Siemens topic. Record the link in the relevant documentation map. Model both a successful path and a stopped command, including what state survives. Keep unsupported commands outside the model.
5. For an arena challenge, add the original, partial and corrected behavior, progressive hints and a diagnosis backed by trace evidence. Verify that only the working implementation passes every probe. Revealing the explanation must never mark the challenge solved.
6. For an AxUnit exercise, generate the ST and test steps from the same plan. Derive expected values from the process requirement independently of the implementation. Include a defect, a case that detects it and a plausible case that misses it.
7. For AXOpen source work, edit [studies.py](scripts/axopen/studies.py) and run the [verification workflow](docs/AXOPEN_CURRICULUM.md#registry-and-reproduction). For a simulation, identify the pinned method and relevant ST test or evidence gap. Add model boundaries, a reproducible scan sequence and checks for unexpected call order. Derive test expectations independently from the reconstruction code. Keep simulated feedback explicit.
8. Test the first invocation, exact boundary, next invocation, reset and relevant failure paths. Exercise the UI with a keyboard, in both themes and on a narrow screen. Run the full check before opening a pull request.

## Model boundaries

- **Scan timing.** One step samples the field, executes the predefined program and records the final outputs at the simulated scan boundary. The watch and timeline describe a completed sample. Field switches affect the next live sample. Selecting an older frame inspects history without rewinding controller memory. The latest 24 scans are retained. The trace is an educational process-image model. Physical I/O update points, direct peripheral access, process image partitions, bus delays, jitter and interrupts depend on hardware and configuration.
- **Tasks and timers.** Tasks run to completion in a specified order. The slower example releases every fourth scan. There is no preemptive scheduler. Timers use the simulated timestamp at invocation with a fixed positive preset. A skipped invocation leaves the recorded instance unchanged. The next call compares the current clock with the stored start time. TON uses elapsed time ≥ preset. A TP edge on the expiry scan starts another pulse immediately. These are lab conventions. Compare the IEC-style examples with Siemens’ [System.Timer OnDelay example](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/system-timer-lib/11.0.232/function-blocks/ondelay/example) before applying them to AX. The playback rate is independent of the configured scan duration. The model omits CPU-specific timer updates, time rollover and finite-width arithmetic.
- **Initialization.** Reset starts a fresh model. Warm restart copies only the values marked retentive by the program. These exercises simplify startup, persistence and power-loss behavior. They cannot establish real restart guarantees.
- **Structured Text.** Listings illustrate specific examples. The browser runs predefined TypeScript equivalents. It does not parse, compile or validate arbitrary IEC 61131-3 code. Passing a simulation cannot demonstrate machine safety, hardware compatibility or production readiness.
- **SIMATIC AX.** The simulated terminal explains each stage in the lab’s own words. Catalogs and dependency graphs are small fixed snapshots. Authentication, registry resolution, real lock generation, PLC connectivity, compiler diagnostics and device transfers are outside the simulation. The 2510 comparison uses Apax Build. The 2610 examples use AX Make and `make.yml`. In the CI exercise an immutable restore and build precede three simulated sealing-station tests. Injecting chained transitions invalidates the build and results. The failing arrival case jumps directly to release on scan 2.
- **AXOpen.** Only selected PLC-side behavior is simulated. Source walkthroughs and references are static. Device state, drive feedback, bus timing, storage and safety functions are outside the model. The studio’s AxUnit-ST 10 examples are separate from the pin’s SDK reference to 9.4.8. No upstream firmware, ST, controller or device tests execute here.
- **AxUnit.** A simulated slot represents a scripted call. Real unit tests do not acquire a chosen scan time by making repeated calls. The dwell example supplies an explicit interval. The fixture exercise deliberately demonstrates state sharing. Mock readings are predefined substitutions. The stand-alone AxUnit CI exercise assumes a successful restore and build. It models the regression suite’s success or assertion failure only. Genuine execution requires an appropriate Siemens project, dependencies, tooling and test engine.

## Documentation versions

The main reference is the [S7 catalog 2610.2.0 package table](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/s7-catalog/2610.2.0/simatic-ax-logic-control-engineering-s7-catalog/catalog-content). Use the in-lesson links for individual commands and language features.

- [2510.3.0 catalog](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax/simatic-ax/2510.3.0) and [removal of Apax Build in 2610](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax/faq/2510/breaking-changes-in-simatic-ax-logic-control-engineering-release-2610/apax-build-cli-tool-build-removed)
- [Apax 4.4.0 manifest](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax/apax/4.4.0/manifest-apax.yml-reference) and [AX Make 1.2.1 configuration](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/make/1.2.1/st-compiler-contribution/configuring-make.yml/configuration-keys)
- [AxUnit-ST 10.0.142 test layout](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/axunit-docs/10.0.142/axunit-st/using-axunit-st/organizing-productive-code-and-tests), [mocking limitations](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/axunit-docs/10.0.142/mocking-with-the-axunit-mocking-framework/limitations) and [exit codes](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/axunit-docs/10.0.142/exit-codes)

## GitHub Pages

In the repository settings, choose **Pages → Build and deployment → Source → GitHub Actions**. The workflow checks pushes, pull requests and manual runs on Node 24. It installs the locked dependencies, runs lint, type checking and Vitest, builds the frontend and runs Playwright in Chromium. Only a successful push or manual run on `main` can publish the checked `dist/` artifact. The deployment job uses the `github-pages` environment and receives the Pages and OIDC permissions.

Vite uses a relative asset base so repository subpaths work without a custom domain or server rewrite. Verify the deployment URL in the Actions summary. If publishing is blocked, check Pages settings, environment protection rules and Actions permissions. No application secrets or backend are required. The GitHub workflow publishes only the learning application. It cannot deploy PLC software.
