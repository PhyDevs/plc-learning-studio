# PLC Learning Studio

Teach experienced software engineers industrial automation and SIMATIC AX through scan timing, deployment, signal diagnosis and stateful tests. Avoid generic programming material, syntax quizzes and algorithms. Keep exactly PLC Runtime Lab, SIMATIC AX Lab, Debugging Arena and AxUnit Lab. All four modules have interactive simulations.

## Architecture

- Keep shared Lesson, Simulation and Challenge contracts in src/model.ts.
- Register modules in src/content/labs.ts. Define runtime lessons, read-only ST excerpts and example input sequences in src/content/runtime.ts. Keep lesson IDs stable and unique because they key saved progress.
- Keep src/simulation deterministic and independent of React, storage and wall time. Pair each runtime lesson ID with a program in src/simulation/programs.ts. Share station programs in src/simulation/stations.ts and their ST excerpts in src/content/stations.ts. Keep the program and ST behavior in sync. Document simplifications and test sequences of scans in Vitest.
- Keep SIMATIC AX lessons, cited Siemens topics and project excerpts in src/content/ax. Check commands, schema fields, package versions and migration rules against the matching release documentation. Model only supported examples in src/simulation/ax. Label the terminal as simulated and keep it disconnected from shells, registries and devices.
- Use src/main.tsx for the React shell and src/ui for reusable components. Runtime panels live in src/ui/runtime and AX panels in src/ui/ax. Use LabIntro for shared lesson controls. Keep navigation and live simulation state transient and use src/store.ts for persisted Zustand state. Migrate existing progress when changing its schema.
- Use Tailwind and theme variables in src/style.css. Check both themes, keyboard navigation and narrow screens.
- Stay frontend-only. Preserve relative Vite asset paths for GitHub Pages.
- Define Debugging Arena incident narratives in src/content/arena.ts. Run controller probes through the runtime engine and project checks through the AX model. Require a matching hypothesis and passing checks for completion. Never infer success from a selected patch ID.
- Define AxUnit Lab lessons, versioned Siemens references and ST renderers in src/content/axunit. Keep the runner in src/simulation/axunit.ts and the explorer in src/ui/axunit. Derive calls and assertions from the same test plan as the example code. Use the same sealing-station test plan for the AX project and AxUnit CI exercises. Check the S7 catalog pin before adopting newer syntax. Browser runs must stay clearly labeled and deterministic, and must never invoke AxUnit or connect to a controller.

## Development

Use Node 24 and npm ci. Start with npm run dev. Install Chromium with npx playwright install chromium or set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to a local Chromium executable. Run npm run check before delivery. It covers lint, strict TypeScript, Vitest, a production build and Playwright against dist at a repository subpath. Extend e2e/studio.pw.ts for changed workflows. For Pages, select GitHub Actions as the deployment source and run Check and publish from main.
