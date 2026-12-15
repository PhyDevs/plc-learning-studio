import { context, object } from "./cycle";
import { drive, component, cylinder } from "./devices";
import { command, messenger } from "./diagnostics";
import { sequence } from "./sequence";

export const benches = {
  "AXOpen.Core.AxoObject": object,
  "AXOpen.Core.AxoContext": context,
  "AXOpen.Core.AxoTaskLight": command(false),
  "AXOpen.Core.AxoTask": command(true),
  "AXOpen.Core.AxoSequencer": sequence(false),
  "AXOpen.Core.AxoStep": sequence(true),
  "AXOpen.Core.AxoComponent": component,
  "AXOpen.Messaging.Static.AxoMessenger": messenger,
  "AXOpen.Components.Pneumatics.AxoCylinder": cylinder,
  "AXOpen.Components.Drives.AxoDrive": drive,
} as const;
