"""Extract only reviewed ST ranges from the registry's immutable Git objects."""

import argparse
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "src/content/axopen/excerpts.json"
REVIEWED = "cfc607c8f7c77992d2e66a1cfa0625af8e6bf902"

# Inclusive, one-based. Resolve unique path suffixes through the existing inventory.
RANGES = {
    "AxoObject": {
        "contextLookup": (54, 69),
        "snapshot": (99, 104),
        "bind": (125, 136),
        "aggregate": (190, 208),
    },
    "AxoObjectExample": {"objectRoot": (6, 13)},
    "AxoObjectTests": {"parentTest": (56, 69)},
    "AxoContext": {
        "cycle": (32, 50),
        "counters": (62, 77),
        "clockGuard": (105, 119),
        "root": (126, 131),
    },
    "AxoContextExample": {
        "program": (7, 14),
        "overrideMain": (19, 24),
        "services": (37, 46),
    },
    "AxoContextTests": {"cycleTest": (47, 53)},
    "AxoTaskLight": {
        "invokeGap": (171, 183),
        "invokeParent": (230, 241),
        "executeParent": (328, 341),
        "previous": (220, 225),
        "admit": (252, 277),
        "finish": (305, 322),
        "duplicate": (343, 353),
        "restore": (291, 299),
        "throw": (429, 439),
        "pause": (491, 516),
        "start": (370, 393),
        "duration": (399, 405),
    },
    "AxoTask": {
        "derivedTask": (10, 10),
        "diagnoseInvoke": (115, 131),
        "commands": (158, 181),
        "delegate": (183, 188),
        "disableRestore": (201, 206),
    },
    "AxoTaskDocuExample": {"taskBody": (18, 28), "taskRequest": (38, 38)},
    "AxoTaskTests": {
        "testSetup": (104, 111),
        "expiredTest": (500, 516),
        "nextTest": (530, 541),
        "duplicateTest": (1424, 1447),
    },
    "AxoSequencer": {
        "openSequence": (96, 130),
        "match": (189, 197),
        "requestStep": (331, 342),
        "move": (301, 315),
        "complete": (356, 365),
        "assign": (404, 419),
        "taskGate": (231, 256),
    },
    "AxoSequencerDocuExample": {
        "sequenceFields": (5, 17),
        "sequenceRun": (20, 47),
        "stepEnable": (62, 79),
    },
    "AxoSequencerTests": {
        "disabledTest": (520, 531),
        "prepare": (99, 122),
        "configTest": (272, 292),
    },
    "AxoStep": {
        "order": (48, 56),
        "stepArgs": (90, 98),
        "simpleStep": (68, 73),
        "history": (124, 136),
        "dispatch": (149, 156),
        "entry": (211, 213),
    },
    "AxoStepTests": {"descriptionTest": (144, 165), "orderTest": (124, 141)},
    "AxoComponent": {
        "requiredHooks": (48, 56),
        "manual": (12, 20),
        "eligibility": (26, 43),
        "refresh": (68, 91),
    },
    "AxoComponentExample": {
        "hooks": (8, 19),
        "process": (21, 38),
        "componentRun": (212, 224),
    },
    "components.pneumatics/ctrl/src/AxoCylinder": {
        "cylinderBase": (16, 16),
        "cylinderRestore": (180, 184),
    },
    "CylinderTests": {"cylinderTest": (107, 122)},
    "AxoMessenger": {
        "serve": (50, 59),
        "propagate": (90, 97),
        "stale": (69, 83),
        "rise": (119, 137),
        "renew": (165, 179),
        "condition": (202, 216),
        "fall": (254, 272),
        "acknowledge": (290, 311),
        "requireAck": (350, 356),
    },
    "AxoStaticMessengerDocuExample": {"messageCall": (87, 98)},
    "AxoMessaging_UnitTests": {"warningTest": (993, 1017)},
}


def extract(reference):
    registry = json.loads((ROOT / "docs/axopen-components.json").read_text())
    upstream = registry["upstream"]
    if upstream["commit"] != REVIEWED:
        raise ValueError("Review all excerpts and explanations before changing the pin")
    paths = {
        path
        for item in registry["components"]
        for path in [item["source"], *item["examples"], *item["tests"]]
    }
    snippets = {}
    for stem, ranges in RANGES.items():
        (path,) = [p for p in paths if p.endswith("/" + stem + ".st")]
        lines = (
            subprocess.check_output(
                ["git", "-C", reference, "show", f"{REVIEWED}:{path}"]
            )
            .decode("utf-8-sig")
            .splitlines()
        )
        for key, (first, last) in ranges.items():
            if key in snippets or not 1 <= first <= last <= len(lines):
                raise ValueError(key)
            snippets[key] = dict(
                path=path,
                first=first,
                last=last,
                code="\n".join(lines[first - 1 : last]),
            )
    return dict(commit=REVIEWED, license=upstream["licenseText"], snippets=snippets)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = extract(args.reference)
    expected = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != expected:
            raise SystemExit("Lesson excerpts differ from the pinned ST")
    else:
        OUTPUT.write_text(expected, encoding="utf-8")
    print(f"{len(data['snippets'])} excerpts from {len(RANGES)} ST files at {REVIEWED}")


if __name__ == "__main__":
    main()
