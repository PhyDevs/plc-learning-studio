"""Rebuild the PLC inventory from a clean, pinned AXOpen checkout. Python 3.10+."""

import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

from guide import LIBRARIES, STAGES, PURPOSE

COMMIT = "cfc607c8f7c77992d2e66a1cfa0625af8e6bf902"
REPO = "https://github.com/Inxton/AXOpen"
OUT = Path(__file__).resolve().parents[2] / "docs"
if len(sys.argv) != 2:
    raise SystemExit("Usage: python3 -B scripts/axopen/inventory.py /path/to/AXOpen")
ROOT = Path(sys.argv[1]).resolve()
SRC = ROOT / "src"
# This scanner is deliberately limited to the syntax present in the pinned ST.
# Keep line numbers stable when removing comments, strings and attributes.
MASK = re.compile(
    r"""//[^\n]*|\(\*.*?\*\)|\{(?:[^"}]|"[^"]*")*\}|'(?:\$'|[^'\n])*'|"[^"\n]*" """.strip(), re.S
)
ID = r"[A-Za-z_]\w*"
REF = ID + r"(?:\." + ID + r")*"
MOD = r"(?:(?:PUBLIC|PRIVATE|INTERNAL|PROTECTED|ABSTRACT|OVERRIDE|FINAL)\s+)*"
DECL = re.compile(rf"(?im)^[ \t]*(CLASS|INTERFACE|TYPE|FUNCTION)\s+({MOD})({ID})\b")
# Some null-object methods declare and assign their result on one line.
# Consume only the return type so a same-line body never becomes API text.
METHOD = re.compile(
    rf"(?im)^[ \t]*METHOD\s+({MOD})({ID})\b"
    rf"(?:[ \t]*:[ \t]*(?:REF_TO\s+)?{REF}(?:\[\d+\])?)?"
)
VARIABLES = re.compile(r"(?is)\b(VAR(?:_INPUT|_IN_OUT|_OUTPUT)?)(\s+PUBLIC\b)?(.*?)\bEND_VAR\b")


def git(*args):
    return subprocess.check_output(["git", "-C", ROOT, *args], text=True).strip()


def path(file):
    return file.relative_to(ROOT).as_posix()


def read(file):
    return file.read_text(encoding="utf-8-sig")


def clean(file):
    return MASK.sub(lambda m: " " + "\n" * m[0].count("\n"), read(file))


def flat(text):
    return " ".join(text.split()).rstrip(";")


def manifest(file):
    # Only the top-level name and direct dependencies map, never devDependencies.
    text = read(file)
    name = re.search(r"""(?m)^name:\s*['"]?([@\w./-]+)""", text)[1]
    mapping = re.search(r"(?m)^dependencies:[ \t]*\n((?:[ \t]+.*\n)+)", text)
    deps = dict(
        re.findall(
            r"""(?m)^\s+['"]?(@[\w./-]+)['"]?:\s*['"]?([^'"\s#]+)""", mapping[1] if mapping else ""
        )
    )
    return dict(package=name, manifest=path(file), dependencies=deps)


def variables(text, fields=False):
    items = []
    for section, public, body in VARIABLES.findall(text):
        if fields != bool(public) or (not fields and section.upper() == "VAR"):
            continue
        for line in body.split(";"):
            var = flat(line.partition(":=")[0])
            if not var:
                continue
            assert ":" in var, var
            items.append(var if fields else section.upper() + " " + var)
    return items


def methods(body, kind, line):
    api = []
    for match in METHOD.finditer(body):
        flags, name = match.groups()
        if kind != "INTERFACE" and "PUBLIC" not in flags.upper():
            continue
        end = re.search(r"(?i)\bEND_METHOD\b", body[match.end() :])
        assert end, name
        args = variables(body[match.end() : match.end() + end.start()])
        api.append(
            dict(
                name=name,
                declaration=flat(match[0]),
                line=line + body[: match.start()].count("\n"),
                parameters=args,
            )
        )
    return api


def declarations(file):
    s = clean(file)
    found = list(DECL.finditer(s))
    if not found:
        assert not s.strip(), path(file)
        return
    scope = re.findall(rf"(?i)\bNAMESPACE\s+({REF})", s)
    assert len(scope) == 1, path(file)
    for m in found:
        kind, _, name = m.groups()
        kind = kind.upper()
        end = re.search(rf"(?i)\bEND_{kind}\b", s[m.end() :])
        assert end, path(file)
        body = s[m.start() : m.end() + end.start()]
        line = 1 + s[: m.start()].count("\n")
        header = re.match(
            rf"(?i){kind}\s+{MOD}{ID}(?:\s+EXTENDS\s+{REF}(?:\s*,\s*{REF})*)?(?:\s+IMPLEMENTS\s+{REF}(?:\s*,\s*{REF})*)?",
            body.strip(),
        )[0]
        if kind == "FUNCTION":
            header = body.strip().splitlines()[0]

        def parents(key):
            values = re.search(rf"(?i)\b{key}\s+({REF}(?:\s*,\s*{REF})*)", header)
            return re.split(r"\s*,\s*", values[1]) if values else []

        record = dict(
            id=scope[0] + "." + name,
            name=name,
            library=file.relative_to(SRC).parts[0],
            kind=kind,
            source=path(file),
            line=line,
            declaration=flat(header),
            extends=parents("EXTENDS"),
            implements=parents("IMPLEMENTS"),
            methods=methods(body, kind, line),
            fields=variables(body, True),
        )
        if kind == "FUNCTION":
            record["parameters"] = variables(body)
        if kind == "TYPE":
            struct = re.search(r"(?is)\bSTRUCT\b(.*?)\bEND_STRUCT\b", body)
            if struct:
                record["fields"] = variables("VAR PUBLIC " + struct[1] + " END_VAR", True)
            else:
                values = re.search(r"(?s)\((.*?)\)", body)
                assert values, path(file)
                record["members"] = [
                    part.strip().split()[0] for part in values[1].split(",") if part.strip()
                ]
        yield record, body


def references(source, symbols, functions):
    # Candidates from type annotations, enum qualifiers and library function calls.
    # An unqualified name is linked only if unique or disambiguated by scope.
    imports = {s.lower() for s in re.findall(rf"(?i)\b(?:USING|NAMESPACE)\s+({REF})", source)}
    tokens = re.findall(
        rf"(?i)(?:\bEXTENDS\s+|\bIMPLEMENTS\s+|:(?!=)\s*(?:(?:ARRAY\s*\[[^\]]+\]\s*OF|REF_TO)\s+)*)({REF})",
        source,
    )
    tokens.extend(re.findall(rf"(?i)\b({REF})\s*#", source))
    tokens.extend(
        t for t in re.findall(rf"\b({REF})\s*\(", source) if t.split(".")[-1].lower() in functions
    )
    result = set()
    for token in tokens:
        key = token.lower()
        matches = symbols.get(key.split(".")[-1], [])
        if "." in key:
            matches = [t for t in matches if t.lower() == key]
        elif len(matches) > 1:
            matches = [t for t in matches if t.rsplit(".", 1)[0].lower() in imports]
        if len(matches) == 1:
            result.add(matches[0])
    return result


def test_kind(file):
    # These are classifications of fixture source, not test results.
    text = clean(file)
    if not re.search(r"(?im)^\s*\{Test(?:\(|\})", read(file)):
        return "support"
    checks = re.findall(r"(?i)\bEqual\s*\(([^;]*)\)", text)
    if len(checks) == 1:
        parts = re.sub(r"(?i)actual\s*:=|expected\s*:=|\s+", "", checks[0]).lower().split(",")
        if len(parts) == 2 and parts[0] == parts[1]:
            return "scaffold"
    return "assertions"


def related_docs(item, docs):
    name = item["name"]
    match = {
        "AxoMessengerService": "AxoMessenger",
        "AxoMessenger": "AxoMessenger",
        "AxoProberWithCounterBase": "AxoProber",
        "AxoProberWithCompletedCondition": "AxoProber",
        "AxoAlert": "AxoAlertDialog",
        "CoordinatesAreNearlyEqual": "RoboticsUtilities",
        "IsNearlyEqual": "RoboticsUtilities",
        "CalculateDistance": "RoboticsUtilities",
    }
    if name.startswith("AxoCRC_"):
        name = "AxoCRC"
    if name == "AxoInspector":
        return [p for p in docs if p.lower().endswith("inspector.md")]
    if name == "AxoInsight":
        name += "_" + Path(item["source"]).parent.name
    target = match.get(name, name)
    return [
        p for p in docs if re.fullmatch(re.escape(target) + r"(?:_v_[\dx_]+)?", Path(p).stem, re.I)
    ]


def purpose(item):
    name = item["name"]
    if name in PURPOSE:
        return PURPOSE[name]
    if name.startswith("_NULL_"):
        return "Fallback implementation of " + ", ".join(item["implements"]) + "."
    if name.startswith("Mock"):
        return "Test double for " + ", ".join(item["implements"]) + "."
    if item["kind"] == "INTERFACE":
        return (
            "PLC contract for " + ", ".join(dict.fromkeys(m["name"] for m in item["methods"])) + "."
            if item["methods"]
            else "PLC marker interface."
        )
    if item.get("members"):
        return (
            "Enumerates "
            + ", ".join(item["members"][:4])
            + (" and other values." if len(item["members"]) > 4 else ".")
        )
    if item["fields"]:
        return (
            "Carries "
            + ", ".join(f.split(":")[0].strip() for f in item["fields"][:3])
            + (" and other fields." if len(item["fields"]) > 3 else ".")
        )
    if item["extends"]:
        return "Specializes " + ", ".join(item["extends"]) + "."
    return "Empty class in this revision of " + item["library"] + ". No PLC members are declared."


def inventory():
    if not __debug__:
        raise RuntimeError("Run without -O so the inventory checks are enabled")
    assert git("rev-parse", "HEAD") == COMMIT, "Unexpected AXOpen revision"
    assert not git("status", "--porcelain"), "Use a clean checkout"
    libs = {}
    records = []
    inactive = []
    for file in sorted(SRC.glob("*/ctrl/apax.yml")):
        if not re.search(r"(?m)^type:\s*lib\s*$", read(file)):
            continue
        key = file.parent.parent.name
        files = sorted(file.parent.glob("src/**/*.st"))
        if not files:
            continue
        stage, problem = LIBRARIES[key]
        libs[key] = dict(
            **manifest(file),
            stage=stage,
            problem=problem,
            sourceFiles=len(files),
            documentation=[],
            tests=[],
            examples=[],
        )
        for f in files:
            rows = list(declarations(f))
            if not rows:
                inactive.append(path(f))
            records.extend(rows)
    assert set(libs) == set(LIBRARIES)
    symbols = {}
    functions = set()
    items = {}
    for item, _ in records:
        assert item["id"].lower() not in {k.lower() for k in items}, item["id"]
        items[item["id"]] = item
        symbols.setdefault(item["name"].lower(), []).append(item["id"])
        if item["kind"] == "FUNCTION":
            functions.add(item["name"].lower())
    roadmap = []
    for key, title, requires, focus, objective in STAGES:
        ids = [ref for name in focus.split() for ref in symbols[name.lower()]]
        for ref in ids:
            items[ref]["stage"] = key
        roadmap.append(
            dict(id=key, title=title, prerequisites=requires, focus=ids, objective=objective)
        )
    assert not (set(PURPOSE) - {item["name"] for item in items.values()})
    for key, lib in libs.items():
        docs = sorted((SRC / key / "docs").glob("*.md"))
        paths = [path(f) for f in docs]
        for file in sorted((SRC / key / "ctrl/test").rglob("*.st")):
            lib["tests"].append(dict(path=path(file), kind=test_kind(file)))
        for item, body in records:
            if item["library"] != key:
                continue
            item.setdefault("stage", lib["stage"])
            item["documentation"] = related_docs(item, paths)
            lib["documentation"].extend(item["documentation"])
            item["examples"], item["tests"] = [], []
            scope = item["id"].rsplit(".", 1)[0]
            evidence = (
                "NAMESPACE "
                + scope
                + "\n"
                + body
                + "\n"
                + "\n".join("IMPLEMENTS " + x for x in item["implements"] + item["extends"])
            )
            item["dependencies"] = sorted(references(evidence, symbols, functions) - {item["id"]})
            item["responsibility"] = purpose(item)
            item["prerequisites"] = next(
                s["prerequisites"] for s in roadmap if s["id"] == item["stage"]
            )
        lib["documentation"] = sorted(set(lib["documentation"]))
    for key, lib in libs.items():
        for test in lib["tests"]:
            if test["kind"] == "assertions":
                for ref in references(clean(ROOT / test["path"]), symbols, functions):
                    items[ref]["tests"].append(test["path"])
    for f in sorted((SRC / "showcase/app/src").rglob("*.st")):
        key = f.relative_to(SRC / "showcase/app/src").parts[0].lower()
        if key in libs:
            libs[key]["examples"].append(path(f))
        for ref in references(clean(f), symbols, functions):
            items[ref]["examples"].append(path(f))
    # Surface the local, named example before incidental references in other stations.
    for item in items.values():
        for key in ("tests", "examples"):

            def rank(p):
                name = item["name"].lower()
                return (
                    not p.lower().startswith(("src/" + item["library"] + "/").lower())
                    and not p.lower().startswith(
                        ("src/showcase/app/src/" + item["library"] + "/").lower()
                    ),
                    name not in Path(p).stem.lower(),
                    "messeng" in name and "messag" not in p.lower(),
                    "axotask" == name and "docu" not in p.lower(),
                    "axomessenger" == name and "static" not in p.lower(),
                    "sequencer" not in p.lower() if name == "axostep" else False,
                    p,
                )

            item[key].sort(key=rank)
    packages = [
        manifest(SRC / key / "ctrl/apax.yml") for key in ["ax.axopen.min", "ax.axopen.hwlibrary"]
    ]
    return dict(
        schemaVersion=1,
        upstream=dict(
            repository=REPO,
            commit=COMMIT,
            license="MIT",
            copyright=read(ROOT / "LICENSE").splitlines()[2],
            licensePath="LICENSE",
            licenseText=read(ROOT / "LICENSE"),
        ),
        scope=dict(
            sources="src/*/ctrl/src/**/*.st under type lib manifests",
            api="Declared public class methods, interface methods, VAR PUBLIC, structure fields, enum member names and function signatures. Inheritance is explicit.",
            references="Conservative static ST name matches. Test references indicate a mention in an assertion fixture, not coverage or a passing test.",
            prerequisites="Editorial study stage IDs, separate from type and package dependencies.",
        ),
        roadmap=roadmap,
        libraries=libs,
        supportingPackages=packages,
        commentOnly=inactive,
        components=list(items.values()),
    )


def write_index(data):
    """Refresh only the derived tables, leaving the reading notes intact."""
    from urllib.parse import quote

    doc = OUT / "AXOPEN_CURRICULUM.md"
    marker = "<!-- AXOPEN_INDEX -->"
    before, found, _ = doc.read_text().partition(marker)
    assert found, "Missing generated index marker"
    symbols = {i["id"]: i for i in data["components"]}
    numbers = {stage["id"]: str(n) for n, stage in enumerate(data["roadmap"], 1)}

    def link(label, source, line=None):
        target = f"{REPO}/blob/{COMMIT}/{quote(source)}"
        if line:
            target += f"#L{line}"
        return f"[{label}]({target})"

    def entry(item):
        label = item["name"]
        if label == "AxoInsight":
            label += " " + item["id"].split(".")[-2]
        return link(label, item["source"], item["line"])

    lines = [
        "## Learning roadmap",
        "",
        "Numbers in the second column refer to earlier topics. Each component name opens the declaration at the pinned revision.",
        "",
        "| Topic | Study first | Reading assignment |",
        "| --- | --- | --- |",
    ]
    for stage in data["roadmap"]:
        title = numbers[stage["id"]] + ". " + stage["title"]
        prereqs = ", ".join(numbers[k] for k in stage["prerequisites"]) or "Scan cycle, interfaces"
        names = ", ".join(entry(symbols[k]) for k in stage["focus"])
        lines.append(f"| **{title}** | {prereqs} | {stage['objective']}<br>{names} |")

    lines.extend(
        [
            "",
            "## Library inventory",
            "",
            "Each folder name links to its PLC manifest. File counts cover the full source directory. The final column counts ST files containing assertions, scaffolding and support code respectively. The template is included for inventory completeness.",
            "",
            "| Library | ST files | PLC responsibility | Tests · scaffold · support |",
            "| --- | ---: | --- | ---: |",
        ]
    )
    ordered = sorted(data["libraries"].items(), key=lambda pair: int(numbers[pair[1]["stage"]]))
    for key, lib in ordered:
        kinds = Counter(t["kind"] for t in lib["tests"])
        counts = " / ".join(str(kinds[k]) for k in ["assertions", "scaffold", "support"])
        lines.append(
            f"| {link(key, lib['manifest'])} | {lib['sourceFiles']} | {lib['problem']} | {counts} |"
        )

    lines.extend(
        [
            "",
            "## Core source and test index",
            "",
            "API names below are selected from the declaration itself. The JSON inventory contains the full declared method lists, parameter modes and additional evidence.",
            "",
            "| Declaration | Direct base and interfaces | Selected API | Reading material |",
            "| --- | --- | --- | --- |",
        ]
    )
    api = {
        "AxoObject": "Run GetContext GetParent GetIdentity",
        "AxoContext": "Run InitializeRootObject OpenCycleCount InjectRtm",
        "AxoTaskLight": "Invoke Execute DoneWhen ThrowWhen Abort Resume Restore",
        "AxoTask": "Invoke Execute SetSuspendMultipleExecuteCallCheck",
        "AxoSequencer": "Open MoveNext RequestStep CompleteSequence",
        "AxoStep": "Execute GetStepOrder GetIsActive",
        "AxoComponent": "Run ActivateManualControl IsManuallyControllable Restore",
        "AxoMessenger": "Serve ActivateOnCondition RequireAcknowledgement",
        "AxoMessengerService": "Run QueueMessage SuspendMessaging ResumeMessaging",
    }
    for name, members in api.items():
        item = next(i for i in symbols.values() if i["name"] == name)
        assert set(members.split()) <= {m["name"] for m in item["methods"]}
        edges = []
        for field in ("extends", "implements"):
            if item[field]:
                edges.append(field + " " + ", ".join(item[field]))
        evidence = []
        for key, label in [
            ("documentation", "Guide"),
            ("examples", "ST example"),
            ("tests", "ST fixture"),
        ]:
            if item[key]:
                evidence.append(link(label, item[key][0]))
        if not item["tests"]:
            evidence.append("No direct fixture indexed")
        lines.append(
            f"| {entry(item)} | {'<br>'.join(edges)} | {', '.join(members.split())} | {' · '.join(evidence)} |"
        )
    doc.write_text(before + marker + "\n\n" + "\n".join(lines) + "\n")


if __name__ == "__main__":
    data = inventory()
    assert (ROOT / "LICENSE").read_bytes() == (OUT / "AXOPEN_LICENSE.txt").read_bytes()
    assert len(data["components"]) == 545 and len(data["libraries"]) == 31
    for item in data["components"]:
        lines = read(ROOT / item["source"]).splitlines()
        start = item["line"] - 1
        assert item["kind"] in lines[start].upper()
        assert item["name"] in "\n".join(lines[start : start + 14])
        for related in item["tests"] + item["examples"] + item["documentation"]:
            assert (ROOT / related).is_file()
        for method in item["methods"]:
            assert method["name"] in lines[method["line"] - 1], (item["id"], method)
        for ref in item["extends"] + item["implements"]:
            assert any(
                r.lower() == ref.lower() or r.split(".")[-1].lower() == ref.lower()
                for r in item["dependencies"]
            ), (item["id"], ref)
    print(
        len(data["components"]),
        "declarations",
        Counter(t["kind"] for library in data["libraries"].values() for t in library["tests"]),
    )
    (OUT / "axopen-components.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    )

    write_index(data)
