# Virtual Production Cell validation backlog

The [six-module release review](../AUDIT.md) records the current evidence. Earlier milestone counts below are historical. An open item may have partial coverage. Keep it open until the complete interaction or engineering review has been exercised.

- [x] Load all six cell views and step each clock at the production subpath. Check a running line suspends when another view is active.
- [x] Compare independent and coordinated XY contours, edit and disengage a cam, investigate an independent electrical case, export a CSV, recover and replay.
- [x] Exercise all 33 preset cases and their recovery at the engine level with a 20 ms scan. Compare tracker and saw registration at 25 ms and 5 ms.
- [x] Check cell views for document overflow at 390 px and sample accessible labels in the commissioning diagram.

## Browser and interaction

- [ ] Serve the production bundle at the repository subpath. Check lazy loading from the sidebar and the sixth dashboard card, switching workspaces, theme changes, console errors and failed requests.
- [ ] Run and pause both clocks. Step from rest with Run set. Compare Play, Start, Stop, Reset, mode changes, speed factors, changing cycle periods, inactive views and returning to the dashboard. Verify no timers persist after leaving the workspace.
- [ ] Exercise mouse, touch and keyboard selection, zoom, drag, fit, SVG layering, actuator motion, lamps, branch routing, active command indicators, all inspector entries, diagrams, ST wrapping and live chart cursors.
- [ ] Test narrow and wide layouts, both themes, keyboard focus, accessible names, contrast, screen-reader use and touch scrolling. Review mobile controls and perform the full accessibility audit here.
- [ ] Profile prolonged runs, trace rollover and interaction latency at 5 ms and 4×. Check memory use and background tab behavior. Compare output at equal simulated times regardless of frame rate.

## Integration and engineering review

- [ ] Replay a batch across the rendered UI. Verify two accepted carriers and one reject, correct gate timing, active CASE highlighting, numeric scaling, dwell reset, manual overrides, misroutes, blocked transfers and stop/restart during every step.
- [ ] Trace blind sensor, zero flow, low supply, jam, permit loss, disabled power and reset through field values, controller input snapshots, published requests and the following scan. Compare the displayed ST branch by branch with the TypeScript controller.
- [ ] Verify a second controller fixture can operate solely against the public virtual I/O contract. Exercise changed sampling periods and verify trace timestamps and memory isolation.
- [ ] Operate both bench modes with all seven commands. Compare profile shapes, quantization, saturation, opposite directions, relative moves, feedback on/off, homing, fault acknowledgement and recovery. Independently review physical units, assumptions, diagrams and German terminology.
- [ ] Check navigation to Runtime, SIMATIC AX and AXOpen and back. Confirm experiments do not earn lesson marks or change the 77 existing lesson IDs. Check old progress migration and localStorage persistence.

## Regression and delivery

- [x] Add production cell Playwright workflows and run `npm run check` at the Pages subpath. Local lint, type check, 501 unit tests, production build and 73 Chromium tests passed. The pinned AXOpen source check passed separately.
- [ ] Independently review external links, source attribution and progress semantics across the complete catalogue.
- [ ] Verify GitHub Pages subpath assets and workflow compatibility in release preparation. No PLC, Siemens compiler, safety validation, field connectivity or hardware commissioning is part of these browser checks.

## Industrial motion systems extension

The preceding Virtual Production Cell implementation (Prompt 12) completed 28 targeted simulation tests and the TypeScript/Vite production build after a trace typing correction. These are historical results from that milestone. The new comparison has its own focused simulation tests in `src/simulation/cell/systems.test.ts`. Neither set replaces the checks below.

- [ ] Exercise the production line and basic motion bench handoffs. Confirm frequency, load, gearbox, lead, inertia, feedback resolution and torque settings arrive with the intended units. Check suspension and restoration of all three independent clocks and that starting a new comparison leaves the source view intact.
- [ ] Verify all seven mechanisms, every selectable motor pairing, duplicate fixtures, comparison copying and reset behavior. Inspect actual SVG clipping, rotation sense, backlash reversal, cable movement, brake indications, force vectors, identifier uniqueness and legend placement in both themes and on narrow screens.
- [ ] Compare the live numeric readouts to the selected trace sample. Check native angular units versus fixture arc travel, cursor and scan spacing, zoomed layouts, extreme values, 1,600-sample rollover, simultaneous axes and rendering performance at high playback speed.
- [ ] Exercise homing after power cycling both encoder types, step-by-step operation, stopped and tripped comparisons, return moves, lift compensation, brake delay, VFD speed clipping, step loss, gear changes and travel limits. Check command availability and fault recovery with unlike mechanisms side by side.
- [ ] Review the diagrams, reference equations, ST fragments, German terms and teaching assumptions independently. Extend the deferred browser, keyboard, accessibility, mobile and cross-module regression suite to cover the comparison. Confirm all existing lesson progress and the original cell, linear axis and rotary axis workflows are unchanged.
The release checks include the original cell tests. Do not infer industrial sizing, brake performance, electrical regeneration or hardware suitability from these numerical models.

## Drive Behavior and Control Engineering Lab

Historical lightweight checks were completed in their respective milestones. Prompt 12 passed 28 targeted tests and the production TypeScript/Vite build. Prompt 13A passed 32 targeted tests and its combined type check and production build. These suites were not rerun for the drive extension. The drive milestone has a separate targeted test file in `src/simulation/cell/drive/drive.test.ts`.

- [ ] Verify the lazy-loaded Drive behavior view, direct access and both handoffs from Compare systems on the production subpath. Check matched initialization, switch-away suspension, return, reset and browser refresh. Confirm no change to six-module navigation, prior simulations, 77 lesson records or stored learning progress.
- [ ] Exercise all 21 guided experiments through the UI. Confirm displayed setup, parameter ranges, units, A/B copying, custom settings, restoration, queued requests, controls and observed signals. Confirm a queued change reaches the PLC and drive according to the displayed periods at every playback speed.
- [ ] Check the seven mechanisms, both viewing directions, diagrams, legend callouts, control-chain arrows and all feedback blocks. Review chart overlays, trace labels, cursor timing, clipping, field weakening, operating point, thermal proxy and brake indications. Check keyboard, touch, theme contrast, narrow screens and assistive technology in the dedicated browser milestone.
- [ ] Compare trace values with internal controller and plant states and independently review metric definitions, energy accounting, sampling and numerical convergence. Review aliasing and solver damping near extreme inertia ratios, low stiffness, low count resolution and high delay. Verify observation windows across retargeting, history rollover, trips and repeated pulses.
- [ ] Exercise command interruption, speed changes, direction reversal, switch and index searches, absolute referencing, encoder loss, reversed polarity, power, software and physical limits, brake release and recovery on both sides. Check a single-side trip and subsequent shared enable.
- [ ] Profile extended runs at maximum playback and trace length. Verify memory bounds, render latency and behavior in inactive tabs. Review illustrative ST, German vocabulary and lesson links.
- [ ] Review simplified VFD and stepper demand laws, current and thermal equivalents, friction, elastic contact and regenerative-work explanations with an independent engineering reviewer. No genuine PLC, motor, industrial safety or power electronics validation is claimed.

## Advanced motion control and multi-axis coordination

Prompt 13B completed its lightweight checks with 36 targeted drive tests and a successful combined TypeScript and production build. The earlier suites were run separately during development. The multi-axis milestone has separate simulation tests at `src/simulation/cell/group/group.test.ts`. The items below remain open.

- [ ] Exercise the lazy tab on the Pages subpath, inactive clocks, switching among all six cell views, reload, resets, run/pause, one scan, time scales, manual/automatic ownership, terminal states and repeated trip recovery. Confirm all six modules and saved progress survive unchanged.
- [ ] Run every preset through the UI. Verify live group changes, setup restarts, retained XY traces, row and SVG selection, shared cursor, recorder pause/restart and history rollover. Verify the illustrative ST viewer and all four AXOpen walkthrough links.
- [ ] Inspect work-frame rotation, XYZ projection and grip clearance, beam/skew magnification, gear phase, cam editor point insertion, removal and seam warnings, trajectory overlays, moving registration marks, operation pulses, roll tangency and chart units. Check both themes, narrow screens, keyboard operation and assistive technology in the dedicated browser milestone.
- [ ] Cross-check analytic and observed limits, curvature jerk, abrupt coupling changes, angle wrap, delayed encoders, torque saturation, true versus measured skew, dwell timing across scan changes and simultaneous trip/stop priority. Compare the solver with finer offline references for extreme compliance, unequal gains, changing inertia, web slack, roll exhaustion and low torque.
- [ ] Profile extended runs at maximum playback, bounds on memory and trace rendering, missed registrations and stop/restart after a fault. Review mechanical approximations, ST fragments, German terminology and process assumptions independently. No genuine PLC, hardware, structural or certified safety validation is claimed.

## Industrial commissioning and troubleshooting

The previous multi-axis milestone completed 30 targeted tests and its combined TypeScript and production build. Those checks were not repeated as a separate suite. The commissioning engine has its own targeted tests at `src/simulation/cell/commission/commission.test.ts`. The remaining checks require broader coverage.

- [ ] Run all 33 cases in guided and independent modes through the browser. Confirm that causes, configuration and hints remain concealed until the intended evidence step. Check free fixture selection, manual startup, forced-input labeling, removing faults, alarm acknowledgement, reset denial, re-enabling, homing, interrupted motion and new start requests.
- [ ] Exercise the commissioning controls on all 16 fixtures, including active-view suspension, changing cycle and playback speeds, reset, leaving the module, toolbar behavior after terminal states and loading the lazy chunk from the Pages subpath. Check all six modules and existing saved lesson progress.
- [ ] Inspect component selection, animated mechanisms, the live cabinet and air paths, device tags, digital and analogue indicators, watch table, timeline ordering, alarm filtering and the feedback-versus-load display. Check both themes, keyboard, touch, assistive technology and narrow layouts in the dedicated validation milestone.
- [ ] Test signal selection, threshold crossings, comparison alignment, time windows, cursor placement and CSV downloads. Check recorder clipping, mixed units, long sessions, 1,200-entry rollover, branch edits, intermittent schedules and replay after repeated resets. Profile memory and event rendering with large traces.
- [ ] Exercise the related Runtime, Debugging Arena, AXOpen and AxUnit links and the embedded feeder regression. Verify integration with the existing controller, drive and multi-axis workspaces.
- [ ] Review each injection and valid fixture combination independently, especially force and pressure approximations, reference changes, current and heat limits, absorption budget, tension polarity, intermittent I/O and sampling aliasing. Cross-check acceptance tolerances, glossary and illustrative ST with an industrial reviewer. No genuine PLC, network, electrical, pneumatic or certified safety validation is implied.
