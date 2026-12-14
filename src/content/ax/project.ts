import { implementation, testSource } from "../axunit/source";
import {
  outputPath,
  pipelineSuite,
  snapshot,
  timerRequest,
  type Workspace,
} from "../../simulation/ax/workspace";

export type FileId =
  | "manifest"
  | "make"
  | "source"
  | "station"
  | "sealer"
  | "tests"
  | "device"
  | "lock"
  | "installed"
  | "hardware"
  | "output";
export interface Entry {
  id: FileId;
  path: string;
  text: string;
  note: string;
}

// Display only the relevant excerpts. Generated state is described in prose
// rather than guessing a lockfile schema, binary format or project script.
export function project(w: Workspace): Entry[] {
  const c = snapshot(w);
  const old = w.scenario === "legacy";
  const entries: Entry[] = [
    {
      id: "manifest",
      path: "apax.yml",
      text: [
        "name: myapp",
        "version: 1.0.0",
        "type: app",
        ...(old || w.issue === "targets" ? ["targets:", '  - "1500"'] : []),
        ...(w.catalog ? ["catalogs:", `  "${c.catalog}": ${c.version}`] : []),
        "devDependencies:",
        `  "${c.sdk}": ^${c.version}`,
        ...(old ? ['  "@ax/apax-build": ^2.1.79'] : []),
        ...(w.timer
          ? ["dependencies:", `  "${c.timer}": ${timerRequest(w)}`]
          : []),
      ].join("\n"),
      note: old
        ? "2510 comparison. Apax Build reads targets here."
        : "Lab excerpt with fixed catalog snapshots. Template scripts and variables are omitted.",
    },
  ];
  if (!old)
    entries.push(
      {
        id: "make",
        path: "make.yml",
        text: `MakeConfiguration:
  - Name: Build
    Type: app
    Targets:
      - ${w.issue === "target" ? '"1500"' : "s7"}`,
        note: "This configuration uses AX Make’s default output directory. The lab shows one build platform.",
      },
      {
        id: "source",
        path: "src/Main.st",
        text: `${w.issue === "using" ? "" : "USING System.Timer;\n\n"}PROGRAM Main
    VAR
        boxPresent : BOOL;
        stable : OnDelay;
    END_VAR
    stable(signal := boxPresent,
           duration := LT#1.2s);
END_PROGRAM`,
        note: "Station sensor excerpt. The OnDelay type comes from the System.Timer library.",
      },
      {
        id: "station",
        path: "src/Station.st",
        text: `NAMESPACE Packing
    INTERFACE IStation
        METHOD Ready : BOOL
        END_METHOD
    END_INTERFACE

    CLASS Station IMPLEMENTS IStation
        VAR PRIVATE
            enabled : BOOL;
        END_VAR${
          w.issue === "method"
            ? ""
            : `
        METHOD PUBLIC Ready : BOOL
            Ready := enabled;
        END_METHOD`
        }
    END_CLASS
END_NAMESPACE`,
        note: "A local interface and its implementation. The example omits the surrounding application wiring.",
      },
      {
        id: "device",
        path: "hwc/Device_PLC_1.hwl.yml",
        text: `Devices:
  - Name: 'Device_1'
    Modules:
      - Apply: 'MyPlc_Template'
        Arguments:
          NAME: 'PLC_1'
          IP_ADDRESS_X1: '192.168.0.1/24'`,
        note: `Template invocation from Siemens’ getting-started guide. Template user ${w.issue === "user" ? "still needs preparation" : "prepared in this scenario"}. No live device.`,
      },
    );
  if (w.scenario === "pipeline") {
    const suite = pipelineSuite(w);
    entries.push(
      {
        id: "sealer",
        path: "src/SealStation.st",
        text: implementation(suite),
        note: "The station must spend a scan in seal (1) before release (2). The controller model follows this listing.",
      },
      {
        id: "tests",
        path: "test/SealStationTests.st",
        text: testSource(suite),
        note: "These fixtures exercise the station model. The same calls and expected results are available in the AxUnit Lab CI exercise.",
      },
    );
  }
  if (w.lock !== "absent")
    entries.push({
      id: "lock",
      path: "apax-lock.json",
      text:
        w.lock === "stale"
          ? "Previous revision\n\nThe lock predates the timer dependency.\nThe manifest now requests it."
          : `Resolved versions\n\n${c.sdk}  ${c.version}${w.timer ? "\n" + c.timer + "  " + c.timerVersion : ""}\n${c.builder}  ${c.builderVersion}`,
      note: "Lab summary of generated data. Review and commit the real lock file with the manifest.",
    });
  if (w.installed)
    entries.push({
      id: "installed",
      path: ".apax/",
      text: "Local dependencies restored.\n\nSelect graph nodes for package details.",
      note: "Lab summary. Apax manages this local folder.",
    });
  if (w.hardware !== "source")
    entries.push({
      id: "hardware",
      path: "hwbin/PLC_1/",
      text:
        w.hardware === "loaded"
          ? "Hardware loaded on simulated PLC_1."
          : "Hardware compiled. No transfer yet.",
      note: "Lab summary of the hardware output.",
    });
  const output = outputPath(w);
  if (output)
    entries.push({
      id: "output",
      path: output,
      text: w.deployed
        ? "Software transferred to simulated PLC_1."
        : "Software built. No transfer yet.",
      note: "Lab summary of the software output.",
    });
  return entries;
}
