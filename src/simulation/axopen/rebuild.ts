import { exercises, type Revision } from "../../content/axopen/rebuild";
import type { Suite } from "../axunit";
import type { Program } from "../runtime";
import { detectEdges } from "../scan";

// Small independent teaching blocks. None of the ST listings is interpreted.
// Each version is tested against the same external input/expectation table.
export function reconstruction(parameter: number, revision: Revision): Suite {
  const exercise = exercises[parameter - 1];
  if (!exercise) throw new RangeError("Unknown reconstruction");
  const { inputs, output, component } = exercise;
  const sample = (high: string[]) =>
    Object.fromEntries(inputs.map((key) => [key, high.includes(key)]));
  const program: Program = {
    inputs: sample([]),
    initial: { [output]: false },
    outputs: [output],
    execute({ previous, inputs: i }) {
      const p = previous.values;
      const v: Record<string, number | boolean> = { ...p };
      const final = revision === 2;
      let result = !!p[output];
      switch (component) {
        case "AxoObject":
          if (!revision) result = i.OfferA && i.Report;
          else {
            if (!p.Bound && (!final || i.ValidParent)) {
              v.Bound = true;
              v.OwnsA = i.OfferA;
            }
            result = !!v.OwnsA && i.Report;
          }
          break;
        case "AxoContext":
          if (final) {
            v.Opened = Number(p.Opened ?? 0) + 1;
            result =
              i.Visit && !!p.LastVisit && v.Opened > Number(p.LastVisit) + 1;
            if (i.Visit) v.LastVisit = v.Opened;
          } else {
            if (revision && i.Visit) v.Seen = true;
            result = !i.Visit && (!revision || !!v.Seen);
          }
          break;
        case "AxoTaskLight": {
          const accepted = final
            ? detectEdges(!!p.Previous, i.Request).rising
            : i.Request;
          result = (accepted || (!!revision && result)) && !i.Confirmed;
          if (final) v.Previous = i.Request;
          break;
        }
        case "AxoTask":
          result = revision
            ? (i.CallA && i.CallB) || (final && result && !i.ResetFault)
            : !(i.CallA || i.CallB);
          break;
        case "AxoSequencer":
          if (revision && i.StartPulse) v.Prepared = true;
          result =
            i.Acquired && (!revision || !!(final ? p.Prepared : v.Prepared));
          break;
        case "AxoStep": {
          const active = i.Selected && (!final || i.Enabled);
          result = revision ? detectEdges(!!p.Previous, active).rising : active;
          if (revision) v.Previous = active;
          if (final) v.Active = active;
          break;
        }
        case "AxoComponent":
          result = (i.Renew || !!p.Previous) && !(final && i.ResetMode);
          if (revision) v.Previous = i.Renew && !(final && i.ResetMode);
          break;
        case "AxoMessenger":
          if (final) {
            if (detectEdges(!!p.Previous, i.Fault).rising) result = true;
            else if (i.Ack) result = false;
            v.Previous = i.Fault;
          } else result = revision ? (result || i.Fault) && !i.Ack : i.Fault;
          break;
        case "AxoCylinder":
          result = (i.Extend || !!p.Demand) && !i.StopPulse;
          if (revision) v.Demand = result;
          if (final && i.Mask) result = false;
          break;
        case "AxoDrive":
          result = i.Request || !!p.Busy;
          if (revision)
            v.Busy = result && !i.DoneFeedback && !(final && i.ErrorFeedback);
          break;
        default:
          throw new Error("Missing reconstruction model");
      }
      v[output] = result;
      const steps = Object.entries(v).map(
        ([k, value]) => k + " = " + Number(value),
      );
      return { values: v, steps };
    },
  };
  return {
    id: "unit-axopen",
    parameter,
    revision,
    defect: revision !== 2,
    period: 10,
    output,
    program: () => program,
    signals: [...inputs.slice(0, 2), output],
    tests: exercise.cases.map(([name, sequence]) => ({
      name,
      calls: sequence.map(([high, expected]) => ({
        inputs: sample(high),
        expected,
      })),
    })),
  };
}
