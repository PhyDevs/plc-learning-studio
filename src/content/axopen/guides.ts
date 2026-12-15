import { object, context } from "./foundation";
import { light, task } from "./tasks";
import { sequencer, step } from "./coordination";
import { component, messenger } from "./devices";
import type { Guide } from "./guide";
import type { ComponentId } from "./lessons";

export const guides: Record<ComponentId, Guide> = {
  "AXOpen.Core.AxoObject": object,
  "AXOpen.Core.AxoContext": context,
  "AXOpen.Core.AxoTaskLight": light,
  "AXOpen.Core.AxoTask": task,
  "AXOpen.Core.AxoSequencer": sequencer,
  "AXOpen.Core.AxoStep": step,
  "AXOpen.Core.AxoComponent": component,
  "AXOpen.Messaging.Static.AxoMessenger": messenger,
};
