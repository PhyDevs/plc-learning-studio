import type { Variant } from "../simulation/stations";

export const stationCode = {
  feeder: {
    incident: "IF Auto THEN\n    Feed := Tray;\nEND_IF;",
    alternative: "Feed := Tray;",
    repair: "Feed := Auto AND Tray;",
  },
  sealer: {
    incident:
      "IF State = 0 AND Box THEN State := 1; END_IF;\nIF State = 1 AND Sealed THEN State := 2; END_IF;\nIF State = 2 AND NOT Box THEN State := 0; END_IF;\nSeal := State = 1; Release := State = 2;",
    alternative:
      "IF State = 0 AND Box THEN State := 1; END_IF;\nIF State = 1 AND Sealed AND NOT Box THEN State := 2; END_IF;\nIF State = 2 AND NOT Box THEN State := 0; END_IF;\nSeal := State = 1; Release := State = 2;",
    repair:
      "CASE State OF\n  0: IF Box THEN State := 1; END_IF;\n  1: IF Sealed THEN State := 2; END_IF;\n  2: IF NOT Box THEN State := 0; END_IF;\nEND_CASE;\nSeal := State = 1; Release := State = 2;",
  },
  printer: {
    incident: "Last := Beam;\nPrint := Beam AND NOT Last;",
    alternative: "Print := Beam;\nLast := Beam;",
    repair: "Print := Beam AND NOT Last;\nLast := Beam;",
  },
} satisfies Record<string, Record<Variant, string>>;
