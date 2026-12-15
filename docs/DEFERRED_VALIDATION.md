# Virtual Production Cell validation backlog

The first implementation milestone covers deterministic simulation unit tests and the production TypeScript/Vite build. Everything below remains **unverified** for this change. Previous five-module results do not cover the new workspace. Run these checks in a dedicated validation milestone before release.

## Browser and interaction

- [ ] Serve the production bundle at the repository subpath. Check lazy loading from the sidebar and the sixth dashboard card, switching workspaces, theme changes, console errors and failed requests. The existing card-count assertion has been updated but has not run.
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

- [ ] Extend Playwright workflows for the cell, then run lint, full Vitest, type check, production build and the complete browser suite using the normal repository checks. Recheck all original modules, links, source attribution and progress semantics.
- [ ] Verify GitHub Pages subpath assets and workflow compatibility in release preparation. Publishing requires separate authorization. No PLC, Siemens compiler, safety validation, field connectivity or hardware commissioning is part of these browser checks.
