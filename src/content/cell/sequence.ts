export const listing = `// Cyclic ST excerpt · Step starts at 0, Reject at FALSE
Active := Run AND Ready;
Infeed := FALSE;
Outfeed := FALSE;
Extend := FALSE;
Position := FALSE;
Inspect := FALSE;
ReleaseStop := FALSE;
Divert := FALSE;
Load := FALSE;
Dwell(IN := Active AND NOT Manual AND (Step = 4)
      AND InPosition AND AtCamera, PT := T#300ms);
IF Active AND Manual THEN
    Infeed := JogInfeed;
    Outfeed := JogOutfeed;
    Extend := JogExtend;
    Position := JogPosition;
    Inspect := JogInspect;
    ReleaseStop := JogReleaseStop;
    Divert := JogDivert;
    Load := JogLoad;
ELSIF Active THEN
    CASE Step OF
        0: Infeed := NOT AtTransfer;
           IF AtTransfer THEN Step := 1; END_IF;
        1: Extend := TRUE;
           IF OutLimit AND Transferred THEN Step := 2; END_IF;
        2: IF InLimit THEN Step := 3; END_IF;
        3: Position := TRUE;
           Outfeed := NOT AtCamera;
           IF AtCamera AND InPosition THEN Step := 4; END_IF;
        4: Position := TRUE;
           Inspect := AtCamera AND InPosition;
           IF Dwell.Q THEN Reject := Defect; Step := 5; END_IF;
        5: Divert := Reject;
           ReleaseStop := GateOut = Reject;
           Outfeed := ReleaseStop;
           IF NOT Present THEN Step := 6; END_IF;
        6: Load := NOT Present;
           IF Present THEN Reject := FALSE; Step := 0; END_IF;
    END_CASE;
END_IF;`;
export const decisions = [
  "The infeed runs until the pallet seats against a stop. A blocked beam alone cannot tell you whether the belt is moving.",
  "Hold the 5/2 valve on until both the cylinder and the part arrive. Try cutting the air mid-stroke. An output bit cannot prove travel.",
  "Remove the coil command. The return port needs pressure too. Wait for the rear switch before indexing.",
  "The stage and belt can move together. The inspection requires both the camera beam and a settled positioning axis.",
  "Dwell is called every scan. Losing alignment restarts the full 300 ms. Latch the result before the part leaves the optics.",
  "Compare gate feedback with the saved defect bit before releasing the pallet. The diverter chooses its lane at 2.10 m.",
  "The feeder loads one new part only when the line is empty. Clear the saved result after presence returns.",
];
