# PLC Learning Studio audit

## Release review across six modules

The five lesson modules still share an eight-stage path. A content check found all 77 lesson IDs, 132 prerequisites pointing to earlier steps and 60 related links resolving to lessons. Each entry had a scenario, concept, explanation and independent design prompt. In the Virtual Production Cell, the same review checked for investigative guidance in 21 drive experiments, 17 coordination presets and 33 troubleshooting cases. Field presence is a structural check. The technical review sampled explanations and compared selected predictions with simulation results.

### Engineering and teaching findings

- **Sampling and acceptance.** A controller can report a completed cut or pickup with the workpiece outside tolerance. The flying saw and tracker now retain the measured position and velocity mismatch at the output pulse. Acceptance checks the independent 2 mm gauge and any member trip at the observation boundary. Compare a 25 ms scan with 5 ms under identical conditions. The learner can distinguish a late latch from a drive that cannot keep up. Return travel no longer appears as a continuous registration error.
- **Recovery.** Reset during deceleration could skip a stop. The session now requires stopping to finish. Stepping forward from history applies intervening setup edits and advances a single PLC scan. The browser exercise requires evidence before disclosure, then tests acknowledgement, correction, a fresh run and replay.
- **Interpretation.** The review sampled timer quantization, function block ownership, the Apax 2610 migration and AxUnit fixture, assertion and mock semantics. Siemens comparisons used local copies of official topics. No fresh vendor documentation sweep or Siemens toolchain run was performed. The AXOpen check compared 545 declarations, 972 method locations, 1,219 dependency names and 79 excerpts from 22 ST files with [the pinned source](https://github.com/Inxton/AXOpen/tree/cfc607c8f7c77992d2e66a1cfa0625af8e6bf902).
- **Usability.** The shared SVG now gives the VFD, air supply and workpiece accessible names that include their visible labels. Each diagram has its own SVG identifiers when multiple views are mounted.

### Evidence and limits

The local release check (`npm run check`) passed lint with zero warnings, TypeScript, all 501 Vitest tests across 16 files, the Vite production build and all 73 Playwright tests in Chromium at the repository subpath. The four new production cell workflows cover switching views, the coordinated XY contour and cam editor, diagnosis and recovery with a CSV and replay, and a 390 px viewport.

A production-bundle browser sweep selected and stepped 22 drive choices, 17 coordination choices and 34 commissioning choices, including custom and free modes. Automated axe checks of the initial state of each of the six cell views found no violations under the selected WCAG 2.0 and 2.1 A/AA tags. A single scan checks startup and wiring of the controls. It cannot establish complete cycle behavior or accessibility.

A separate engine sweep exercised every authored commissioning case at 20 ms. All 33 failed acceptance with the preset fault and all 33 passed after removing it, acknowledging, resetting and recovering the reference where required. This covers one recovery sequence per case. Parameter combinations, long recordings, assistive technology and industrial validation remain outside this result. See the [validation backlog](docs/DEFERRED_VALIDATION.md).

The following sections record earlier milestones and their original scope.

## Educational review for the first stable release

### Scope and findings

The review covered all 77 lesson entries across the existing five modules. The largest teaching gaps were the jump from module to module, a manual completion mark that obscured what had been checked, and examples that could be read without making or testing a prediction. A successful simulated command could also be mistaken for proof of what had changed in the project.

The dashboard now launches an [eight-stage path](src/content/path.ts) with 132 prerequisite links and 60 additional connections. It starts with signal sampling and output writes, introduces diagnosis alongside the relevant runtime fault, and brings testing into the path as soon as the learner has a stateful instance and a project. Later stages cover task timing, transition policy, build reproducibility, component ownership, source analysis and device handshakes. Sidebar modules and lesson pickers retain their original browsing order. Prerequisites are recommendations. No material is locked.

Each lesson has an independent design assignment under **Design & connections**. It asks the learner to apply the mechanism to a different operating condition, choose an owner or a publication point, and explain what the observation would establish. The prompts are instructor guidance. They do not claim to document vendor design intent. The review tightened introductory explanations and preserved the original diagnostic cases, ST evidence and implementation comparisons.

| Module | What changed and what the learner must show |
| --- | --- |
| PLC Runtime Lab · 13 | Predict two readings before replaying a fresh input trace. The same runtime drives grading, watch and timeline. For example, compare the TON sample at 30 ms with the capped elapsed value at 45 ms. Predict the startup baseline separately from the count after the first new call. |
| SIMATIC AX Lab · 11 | Reproduce and correct the relevant workflow in the simulated terminal. Identify project evidence in the explorer, such as the lock that resolves a timer version or the output directory that records a transfer. The legacy comparison and the 2610 exercise are independent. |
| Debugging Arena · 12 | Enter incidents from the related design lesson, investigate the trace and test a change. Reading a solution or choosing a patch never solves an incident. The cause and all recorded probes must agree. The feeder fault leads to a regression test with identical final inputs and different histories. |
| AxUnit Lab · 8 | Catch an injected failure, disable the defect and pass every case at the same parameter. A passing example, one selected success or a cadence that misses the dwell boundary cannot establish the comparison. The function block lessons link directly to the fixture and scan-sequence tests. |
| AXOpen Lab · 33 | The roadmap is reading only. Ten component exercises use the existing TypeScript models. Twenty-two paper traces require both the predicted result and the passage containing the relevant statement. Compare CASE dispatch with ordered step gates, and PLC releases with context counts. No declarations or simulations were added. |

### Progress and recommendations

The [progress model](src/learning.ts) separates self-reported reading, practice and demonstration. Practice records a submitted prediction, a workflow checkpoint, a manually executed test or a validated diagnosis, including unsuccessful attempts. Demonstration requires the lesson-specific check. It includes practice and remains recorded after a retry. Undoing a reading mark does not erase exercise evidence. The 77 reading marks and 76 checks have different denominators. Path coverage counts a lesson once if read or demonstrated.

The dashboard recommends the earliest uncovered lesson with its prerequisites met. The lesson view can surface a missing ancestor or a related next step. After coverage, outstanding checks return for practice. The localStorage migration treats legacy manual marks as reading. Solved Arena incidents keep their prior evidence because the old validator already required a supported cause and passing cases. A reference-only declaration, preloaded example or opened lesson cannot earn credit. The storage key and lesson IDs remain stable.

### Source integrity

- Compared the 79 original AXOpen excerpts and 91 walkthrough passages line by line with the clean [pinned checkout](https://github.com/Inxton/AXOpen/tree/cfc607c8f7c77992d2e66a1cfa0625af8e6bf902). All 170 matched. Each new paper trace has a test for a specific statement at its original line number. The prerequisite test follows the pinned curriculum’s topic relationships. These checks do not prove an ST execution result.
- Checked SHA-256 values for the registry, license, inventory generator and original guide. All matched their previous values. The registry was never regenerated during this review. The previous expansion audit below describes separate, earlier reproduction work.
- All 72 Siemens URLs in the documentation maps, README and audit returned HTTP 200. Of these, 71 matched previously retrieved Siemens tables of contents. The other is the 2510.3.0 catalog landing page. This review checked reachability and preserved versioned references. It did not repeat the earlier clause-by-clause syntax review or establish toolchain compatibility.

### Browser and release review

The complete local `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run check` exited successfully on Node 24.22.3 with Chromium 156. The test target was the production bundle at `/plc-learning-studio/`.

| Check | Result |
| --- | --- |
| ESLint and strict TypeScript | Passed with zero lint warnings allowed |
| Vitest | 296 passed across 11 files |
| Vite production build | Passed with relative asset paths |
| Playwright | 69 passed in Chromium, including both themes and the corrected mobile test |
| Independent navigation and full path checks | 192 links verified and all 76 exercises completed at each of two viewport sizes |
| Source integrity and whitespace | All 170 excerpt comparisons, four invariant checksums and `git diff --check` passed |

The following checks supplement the automated suite.

- A separate traversal of the production UI followed all 77 steps and completed all 76 exercises in Chromium at 320 × 880 in the light theme and 1366 × 880 in the dark theme. The script checked the lesson heading, opened each design assignment, ran the relevant exercise and checked for page-level horizontal overflow. Both traversals ended with 77 read, 76 practiced and 76 demonstrated after refresh. Browser automation used known answers, which verifies application behavior without measuring learning.
- A separate navigation sweep followed all 132 prerequisite links and 60 related links. Each reached the expected module and title. All three progress counts stayed at zero. Visual inspection included the dashboard, path, design prompts, scan predictions, source evidence and the AX project check at desktop and phone widths.
- During review, an explorer test requested an item outside the active topic. It now selects the reference-only IAxoObject interface in the visible topic. The new phone test initially assumed there was exactly one paragraph in a design panel. It now targets the assignment immediately after its heading, allowing additional practice instructions. Both corrected paths passed. An ESLint line-break issue in the passage check was resolved by naming the selected source line.
- After the full suite’s build, the sidebar label changed to “Checks passed” followed by the count. Lint, type checks, all 296 unit tests and the build ran again. A separate production smoke test verified counts of zero, one and two across AX, AxUnit and reload. The application bundle difference after normalizing asset filenames was limited to that label.

### Remaining limitations

- Checks establish a result for a bounded scenario. Following hints and repeating a check is allowed. The application cannot assess a free-form design, certify competence or measure long-term retention. No learner study was conducted.
- Reading is self-reported and stored in the browser. Partial terminal workflows, current inputs, predictions and test configuration are transient. Saved evidence is local to one browser profile and origin.
- Educational simulations omit real scheduler preemption, fieldbus timing, vendor firmware and physical response. No ST compiler, genuine Apax or AxUnit process, upstream ST fixture, PLC, drive, sensor or production network was exercised. The source studies remain tied to the pin. The separate studio AxUnit-ST 10.x examples are not a claim of compatibility with the pinned SDK’s 9.4.8 dependency.
- Browser checks use Chromium viewports. Physical phones, other browser engines and assistive technology sessions remain outside this run. Hosted CI and live Pages were not verified. No push, tag or deployment was performed.

---

## Previous AXOpen expansion and five-module regression review

The studio now contains 77 progress entries across five modules. PLC Runtime Lab has 13, SIMATIC AX Lab has 11, Debugging Arena has 12, AxUnit Lab has eight and AXOpen Lab has 33. The AXOpen reconstruction suite in AxUnit uses the selected teaching block’s three scripted cases. Injecting the defect selects the intermediate version. The original four-module audit is preserved below as a historical record.

### Source, attribution and scope

The source is [Inxton/AXOpen at `cfc607c8f7c77992d2e66a1cfa0625af8e6bf902`](https://github.com/Inxton/AXOpen/tree/cfc607c8f7c77992d2e66a1cfa0625af8e6bf902). Copyright (c) 2022 MTS spol. s r.o. and Contributors. The [MIT notice](docs/AXOPEN_LICENSE.txt) accompanies the registry and both sets of excerpts. The [curriculum](docs/AXOPEN_CURRICULUM.md) covers PLC-side ST only.

| Coverage at the pin | Count | Evidence available |
| --- | ---: | --- |
| Interactive | 10 | Selected cyclic behaviors, fault controls, watch, timeline, state paths and three-stage reconstructions. Eight also have full core source guides. |
| Source walkthrough | 22 | 91 annotated selections comprising 66 implementation or contract passages, 16 showcase excerpts and nine fixture excerpts. |
| Reference only | 500 | 125 short readings on concrete branches or contracts, plus 375 supporting records such as enums, data layouts and inherited status types. |
| Not yet covered | 13 | Eight upstream template entries and five empty declarations. Their inventory and source remain visible without lesson credit. |

The orientation is separate from the 545 declarations. All 109 roadmap focus declarations have a lesson or an authored reading. The 17 topics share the original inventory. Direct dependency links, reverse references and the namespace filter distinguish similarly named adapters.

### Findings and corrections

- The pinned OffDelayTimer stores the low input during its falling visit. The next low visit can exit before elapsed-time evaluation. The fixture jumps from 9 s to 14 s. The new walkthrough inserts a 10 s observation on paper to expose the difference. PulseTimer’s low return also bypasses the update to previous input state. These observations concern the pinned implementation. The Runtime Lab keeps its own stated timer semantics.
- AxoDo copies its output before evaluating its command tasks. AxoAi returns early for a zero raw span but continues on zero gain. The source studies ask which published value an observer would see after each branch.
- The messaging service writes a selected queue slot without advancing the index in the shown method. A successful return alone cannot establish that two messages occupy distinct slots. The service and logger studies distinguish slot reuse from filtering.
- Versioned vision references identify the declared namespace and precise trigger branch. A guard fixture does not establish a successful camera transaction. The drive adapter test override is empty and the motion fixture is a scaffold. Drive and cylinder feedback remain manually supplied.
- A comparison notice inherited fixed sidebar positioning in the first browser check. It now renders in the normal document flow. The browser regression includes a 320 px viewport and navigation back to the explorer. The mobile progress check uses the visible dashboard card after reload.

### Source verification and update controls

- `npm run axopen:verify -- /tmp/axopen-reference` reproduced the pinned registry and generated curriculum index in a separate directory and compared the existing 79 core excerpts, 22 walkthroughs and 125 annotated references. A separate pin check resolved all 35 simulation evidence ranges. The verification covered the license, 545 declaration bodies, 972 method locations, field and parameter names, 1,219 dependency names, 486 showcase and 175 fixture references. The additional name checks remove comments, attributes and strings. They are static checks of selected ST and indexed names. Method correctness and the intended meaning of all fields cannot be proved by matching text.
- The [comparison command](scripts/axopen/review.mjs) returned no changes for the pin against itself. A real historical comparison against [49baee92b7493dbcbdaceae4af382f9978f746f7](https://github.com/Inxton/AXOpen/tree/49baee92b7493dbcbdaceae4af382f9978f746f7) found changes in AxoTaskLight, AxoTask and AxoRemoteTask around remote restore flags. The conservative impact analysis identified 64 declarations including 18 lessons. The candidate was older than the pin and was used only to exercise review. The dashboard displayed that report without changing the source links. Invalid report pins and unavailable Git objects were rejected. Comparing checksums before and after the command confirmed that the source assets, registry, curriculum and license stayed unchanged.
- The tool uses committed paths, evidence links, reverse type and package dependencies. It cannot infer all runtime dependencies or resolve newly introduced names automatically. New or unmatched files need a manual decision. Follow the [review procedure](docs/AXOPEN_CURRICULUM.md#review-an-upstream-change) before repinning.
- Separate Chromium traversals at 1380 px and 320 px opened all 545 declarations, compared their names, source anchors, responsibility text and declared API counts with the registry, and checked all 125 reference listings. At 320 px an additional axe scan found no violations in the sampled open reference, imported review and walkthrough states. This checks presentation consistency. It cannot establish that a device conforms to the source contract.

### Five-module test results

The final `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run check` exited successfully on Linux with Node 24 and Chromium 156. The first combined browser run exposed a progress assertion fixed at 11 AXOpen entries. It now reads the registered lesson count and verifies credit before and after undo.

| Check | Final result |
| --- | --- |
| ESLint and strict TypeScript | Passed with zero lint warnings allowed |
| Vitest | 225 passed across 10 files |
| Vite production build | Passed with relative asset paths |
| Playwright | 64 passed against the built app under `/plc-learning-studio/` |
| Pinned source verification and `git diff --check` | Passed |

The browser tests covered the original four modules, existing simulations, reconstruction and AxUnit handoffs, the four dashboard filters, vendor versions, all 91 new source passages, saved progress, keyboard navigation and comparison imports. Live GitHub Pages and hosted Actions were outside this local check.

### Simulation and verification limits

All browser execution is educational TypeScript. ST snippets are read-only and the new source studies do not simulate devices. No upstream ST fixtures, Siemens compiler, genuine AxUnit runner, external storage, PLC or hardware were exercised. Fieldbus effects, motion physics, safety functions, live inspection and commissioning remain unverified. The pinned SDK’s AxUnit-ST 9.4.8 dependency and the studio’s separate 10.x examples must be assessed separately.

---

## Historical four-module audit

**14 December 2026** · Base revision `7d63799` and the local corrections listed below.

The audit covered all 43 entries in the four existing modules. It combined inspection of Structured Text (ST), TypeScript and lesson content with deterministic test sequences, Chromium interactions against the production bundle, and review of versioned Siemens documentation. No new labs, exercises or controls were added.

## Implemented features

| Module | Material and behavior reviewed |
| --- | --- |
| PLC Runtime Lab · 13 lessons | Scan cycle, latched input image, ordered writes, explicit temporary initialization, independent FB memory, TON/TOF/TP, sampled edges, cyclic release, priority, CASE transitions and retained startup data. Inspected the ST viewer, field switches, watch, cycle selector, playback, stepping, reset, warm restart, examples, trace navigation and timing diagram. |
| SIMATIC AX Lab · 11 lessons | Project explorer, manifest, SDK and libraries, catalog selection, dependency graph, locks, namespaces, interfaces, build migration, S7 targets, hardware preparation, simulated download and CI. The simulated terminal accepts a limited set of commands and displays explanatory checkpoints. |
| Debugging Arena · 12 challenges | Ten controller incidents cover stale feed, transfer interlocks, counter lifetime, edge order, skipped timer calls, shared FB instances, alarm writes, chained transitions, task order and missed reports. Two project incidents cover incompatible package requests and a legacy target. Each has recorded cases, a watch, traces, three hints, a diagnosis, trial changes and a revealable repair. |
| AxUnit Lab · 7 lessons | 21 cases across seven suites cover edge sequences, exact boundaries, fixture isolation, explicit elapsed time, mocked readings, feeder regression and a CI gate. The explorer supports a single case or a suite, parameter changes, defect injection, ST listings, assertions, skipped calls and failure traces. |

The dashboard and sidebar use the same lesson IDs as the Zustand progress store. The browser tests exercise both themes, keyboard navigation, lesson boundaries, resume, completion and undo. Simulation state remains transient. The controller engine has no dependency on React, storage or the wall clock. The Arena and AxUnit runner reuse it, and the AX and AxUnit CI exercises share a sealing-station plan.

## Missing or incomplete features

No missing lesson, empty exercise, generic programming quiz or unfinished control was identified in the audited paths. A source scan for common placeholder markers supplemented the content review. Deliberately faulty examples remain available for diagnosis. Their correct behavior is specified separately and checked against multiple cases. Revealing a solution alone does not award completion.

The project files are excerpts. They omit complete application wiring, real credentials, generated lock contents and some template files. The browser supports the supplied scenarios only. A complete IEC compiler, unrestricted terminal and connections to Siemens tools or devices are outside the application's stated scope.

## Technical inaccuracies found

| ID | Evidence and impact |
| --- | --- |
| 1 · Task restart | The period-four tasks used the continuous trace index. Restarting after 1, 2, 3 or 27 scans missed the first release of the new startup sequence. Only the four-scan offset passed the new test before the fix. This was an engine issue. The UI offers warm restart on the retention lesson only. |
| 2 · Timer and startup explanations | Every timer linked to OnDelay. The text left room to equate the lab's exact expiry rule with Siemens behavior, and the off-delay experiment depended on an unstated cycle time. The startup instructions implied Reset also reset the chosen period. |
| 3 · State machine | The displayed state 1 only tests Full. Removing Bottle during filling leaves Filling true. The simulation agreed with the listing, but the explanation missed that consequence. |
| 4 · AX explorer | With src collapsed, injecting chained transitions opened SealStation.st without revealing any selected row. Automatic selection could also hide the test file after a run. |
| 5 · AX test workflow | The test build reused a source-only compilation description. The AxUnit layout explanation omitted the requirement for a namespace in at least one ST file under src/. |
| 6 · AxUnit observations | The dwell trace omitted DeltaMs even though the ST supplied it. The boundary and mock traces used Limit, Full and Reject where the ST uses Setpoint, IsFull and RejectLoad. These differences made it harder to follow an assertion back to its input and result. |
| 7 · Timing diagram | On a 320 px viewport, five-digit millisecond labels overlapped during extended playback. Label spacing was a fixed percentage of the plot regardless of text length. |

## Fixes applied

1. Reset the task release count independently of elapsed time and trace numbering. Both the runtime slow task and the Arena reporter now release on calls 1 and 5 of a new run. Added tests for all five offsets, mixed cycle times and preserved trace history.
2. Linked each timer to its corresponding System.Timer topic, identified the lab's expiry convention and specified the cycle assumptions. Clarified what Reset preserves. Added a 40 ms TP regression at 15 ms intervals.
3. Documented and tested the missing-bottle sequence. Kept the teaching example's one-branch-per-call behavior intact.
4. Made the AX explorer reveal the parent of an automatically selected file. Added coverage for both src/ and test/ and for switching between release snapshots.
5. Corrected the simulated test build checkpoint to explain discovery in test/ alongside src/. Stated the AxUnit-ST 10.0.142 namespace requirement.
6. Derived the dwell listing, assertion rows and trace inputs from the same argument list. Matched function and parameter names to ST and explained the mock diagnostics. Added checks for the exact failing cases at every available setting.
7. Spaced time labels using the plot width and timestamp length. Kept all 24 selectable samples and the actual time proportions. Added a narrow-screen playback regression.

## Technical review and Siemens references

- **PLC execution.** Checked the input latch against a mid-scan field change, the intermediate write against the published command, and instance state against explicit per-call initialization. Checked the first call, edge history, held levels, unequal scan intervals, delayed and canceled expiry, one CASE branch per scan and retained values before the restart increment. The simplified priority exercise orders two ready tasks. Siemens documents [program execution order](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/st-docs/12.1.165/program-structure/configuration/program-execution-order) within a task and [retentive variables](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/st-docs/12.1.165/program-structure/variable-sections/retentive-variables-retain) separately.
- **Timers.** The generic timers sample logical time on invocation. A 40 ms TON first observed at 0, 15, 30 and 45 ms turns on at 45 ms. The two delay topics describe a signal held for more than the duration. The model uses elapsed time ≥ preset and permits a fresh TP edge on the expiry call. Exact device boundary behavior remains unverified. Compare [OnDelay](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/system-timer-lib/11.0.232/function-blocks/ondelay), [OffDelay](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/system-timer-lib/11.0.232/function-blocks/offdelay) and [Pulse](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/system-timer-lib/11.0.232/function-blocks/pulse).
- **AX releases.** Checked the [2510.3.0 catalog](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax/simatic-ax/2510.3.0/simatic-ax-catalog/catalog-content) and [2610.2.0 S7 catalog](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/s7-catalog/2610.2.0/simatic-ax-logic-control-engineering-s7-catalog/catalog-content). The legacy comparison uses @ax/sdk and Apax Build 2.1.79. The 2610 snapshot uses @ax-as/s7-sdk, Apax 4.4.0, Make 1.2.1, ST Compiler 12.1.165, System.Timer 11.0.232 and AxUnit-ST 10.0.142. Checked [removal of apax build](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax/faq/2510/breaking-changes-in-simatic-ax-logic-control-engineering-release-2610/apax-build-cli-tool-build-removed), the [Make configuration keys](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/make/1.2.1/st-compiler-contribution/configuring-make.yml/configuration-keys), selection of s7 in make.yml and the sample output path.
- **Apax and deployment.** Compared manifest fields, strict resolution, catalog alignment, immutable restore and dependency inspection with the [versioned AX references](src/content/ax/docs.ts). The Arena deliberately fixes the timer request at 11.0.205 to conflict with 11.0.232. A caret range starting at 11.0.205 would include 11.0.232. Hardware compile, load and software transfer are project scripts from the getting-started workflow. The lab's ordered CI gates are exercise rules.
- **AxUnit.** Compared generated ST with the [10.0.142 references](src/content/axunit/docs.ts) for test pragmas, parameterized VAR_INPUT, permitted variable sections, public methods, Equal(actual, expected), fixture versus per-test initialization, [function mocking](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/axunit-docs/10.0.142/mocking-with-the-axunit-mocking-framework/examples/mocking-a-function), category filters and [make-based testing](https://docs.industrial-operations-x.siemens.cloud/r/en-us/ax-as/axunit-docs/10.0.142/migrating-to-make-based-testing). The regression job models success and assertion failure (255). Other tool failures have separate exit codes.
- **Educational checks.** An alternative Arena patch must fail at least one probe. A correct patch with a wrong diagnosis must remain unsolved. In AxUnit, a fixture reset can pass in isolation and fail in sequence. For a strict comparison at 30 ms, 5, 10 and 15 ms samples expose the defect. At 20 and 25 ms the sample sequence skips equality, so that defect escapes. Those passing runs are intentional.

## Test results

Ran locally on Linux with Node 24.22.3, npm 11.19.1 and Chromium 156.0.8078.79. The baseline `npm ci` and `npm run check` passed 148 Vitest and 33 Playwright tests. The new restart regression then reproduced four failures on the original engine. The final `npm run check` exited successfully after the fixes.

| Final check | Observed result |
| --- | --- |
| `npm run lint` | Passed with zero warnings allowed |
| `npm run typecheck` | Passed. A separate TypeScript run with unused locals and parameters enabled also passed. |
| `npm test` | **162 of 162 passed** across six files with Vitest 4.1.12 |
| `npm run build` | Passed. Vite 7.3.8 generated the production bundle. |
| `npm run test:browser` | **36 of 36 passed** against the built app under `/plc-learning-studio/` |
| Additional checks | `git diff --check`, Prettier on changed TypeScript files and actionlint 1.7.9 passed. `npm audit` reported zero known vulnerabilities. |

- [Playwright](e2e/studio.pw.ts) exercised every lesson picker at 375 px, all 19 runtime input switches, the 320 px long-running plot, AX failure and recovery paths, all recorded Arena cases and every AxUnit case. All 29 parameter choices ran in the browser with the normal implementation. Vitest also checked the exact failing cases with defects injected for all 29 choices.
- Chromium preserved completion after reload for a representative lesson in each module, including a solved incident. Theme, undo, invalid saved data and denied storage were also exercised. Automated axe checks reported no violations on the sampled dashboard and lab states in both themes. The suite recorded no page exceptions, console errors or HTTP error responses.
- A separate, one-off Chromium traversal selected all 156 loaded runtime samples and checked the selected scan and timestamp. It also activated 72 initial AX file entries, 55 graph nodes, 27 suggested commands, 79 resulting checkpoints and 36 Arena hints across the lessons. These are counts of interactions, including repeated controls across lessons. This traversal is separate from the 36 Playwright tests in the repository.
- All 70 distinct Siemens paths in the two documentation maps and README returned HTTP 200. The Siemens topic API returned body text for 69 entries. The other entry is the 2510.3.0 catalog landing page, so the review used its catalog content table. Including this report, 72 distinct paths returned HTTP 200. Reachability was checked separately from the technical comparisons above.
- npm warned about the esbuild 0.28.2 postinstall script lacking an explicit allowScripts entry. It did not prevent installation, compilation or browser testing.

To repeat the main checks, install the locked dependencies with `npm ci`, install Playwright Chromium or specify an existing binary, then run `npm run check`. This audit used `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`.

## Remaining limitations

- Apax was unavailable. No Siemens compiler, genuine AxUnit runner, package registry, PLC, hardware download or Siemens CI job was exercised. The syntax review is documentary. ST and TypeScript agreement was checked by reading the examples and testing selected sequences. Compiler acceptance and exhaustive equivalence remain unverified.
- The model omits CPU-specific I/O partitions, asynchronous interrupts, task preemption, jitter, finite-width overflow and device-specific power-loss behavior. Playback speed is independent of the simulation clock. The examples cannot establish machine safety or real-time performance.
- Browser coverage used Chromium on Linux and emulated viewport sizes. Firefox, WebKit, physical touch devices, assistive technology and every possible ordering of user actions remain untested. Automated accessibility checks cover selected states only.
- The production build was served locally. The audit did not publish the changes or run GitHub-hosted CI. No failing local check remained.
