"""Check the inventory, source readings, license and excerpts against a clean pin."""
import argparse
from functools import cache
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from studies import notes, studies

BASE = Path(__file__).resolve().parents[2]
CONTENT = BASE / "src/content/axopen"
DOCS = BASE / "docs"
PIN = "cfc607c8f7c77992d2e66a1cfa0625af8e6bf902"


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def rebuild(reference):
    # Run the existing inventory checks away from the authoritative files.
    with tempfile.TemporaryDirectory() as folder:
        scratch = Path(folder)
        tools = scratch / "scripts/axopen"
        tools.mkdir(parents=True)
        (scratch / "docs").mkdir()
        for filename in ["guide.py", "inventory.py"]:
            shutil.copy(Path(__file__).with_name(filename), tools)
        for filename in ["AXOPEN_LICENSE.txt", "AXOPEN_CURRICULUM.md"]:
            shutil.copy(DOCS / filename, scratch / "docs")
        subprocess.run([sys.executable, "-B", tools / "inventory.py", reference], check=True)
        for filename in ["axopen-components.json", "AXOPEN_CURRICULUM.md"]:
            require((scratch / "docs" / filename).read_bytes() == (DOCS / filename).read_bytes(),
                    f"Inventory mismatch in {filename}")
    subprocess.run([sys.executable, "-B", Path(__file__).with_name("lesson_sources.py"),
                    reference, "--check"], check=True)


# Independently check the named symbols within each declaration. Preserve
# line numbers when suppressing comments, strings and attributes. This is
# deliberately a lexical cross-check, not an ST compiler or type resolver.
MASK = re.compile(r"//[^\n]*|\(\*.*?\*\)|\{[^}]*\}|'(?:\$'|[^'\n])*'", re.S)


@cache
def source_lines(path):
    source = path.read_text(encoding="utf-8-sig")
    return MASK.sub(lambda m: " " + "\n" * m[0].count("\n"), source).splitlines()


def check_symbols(reference, components):
    names = {c["id"]: c["name"] for c in components}
    methods = edges = 0
    for item in components:
        path = item["source"]
        lines = source_lines(reference / path)
        end = min((other["line"] - 1 for other in components
                   if other["source"] == path and other["line"] > item["line"]),
                  default=len(lines))
        body = "\n".join(lines[item["line"] - 1:end]).lower()
        symbols = set(re.findall(r"\b\w+\b", body))
        expected = [item["name"], *item["fields"], *item.get("members", []),
                    *item.get("parameters", [])]
        for method in item["methods"]:
            line = lines[method["line"] - 1]
            require(re.search(r"\b" + method["name"] + r"\b", line, re.I),
                    (path, method["line"], method["name"]))
            expected.extend(method["parameters"])
            methods += 1
        for dep in item["dependencies"]:
            expected.append(names[dep])
            edges += 1
        for value in expected:
            for word in re.findall(r"\b[A-Za-z_]\w*\b", value):
                require(word.lower() in symbols, (item["id"], value, word))
    print(f"{len(components)} declaration bodies, {methods} method locations, "
          f"{edges} resolved dependency names checked")


def readings(reference, registry):
    components = registry["components"]
    check_symbols(reference, components)

    def resolve(name):
        matches = [c for c in components if c["id"].endswith("." + name)]
        require(len(matches) == 1, f"Use an unambiguous qualified name for {name}")
        return matches[0]

    def excerpt(component, first, last, key=""):
        if ":" in key:
            name, key = key.split(":")
            component = resolve(name)
        if re.fullmatch("[et][0-9]+", key):
            path = component["examples" if key[0] == "e" else "tests"][int(key[1:])]
        else:
            component = resolve(key) if key else component
            path = component["source"]
            require(first >= component["line"], (component["name"], first))
        lines = (reference / path).read_text(encoding="utf-8-sig").splitlines()
        code = "\n".join(lines[first - 1:last])
        require(0 < first <= last <= len(lines) and code.strip(), (path, first, last))
        return dict(path=path, first=first, last=last, code=code)

    lessons = []
    chapters = {}
    references = {}
    for name, (title, concept, scenario, explanation, passages) in studies.items():
        item = resolve(name)
        lessons.append(dict(id="axopen-read-" + name.lower(), component=item["id"],
                            title=name + " · " + title, concept=concept,
                            scenario=scenario, explanation=explanation))
        chapters[item["id"]] = [
            dict(title=heading, note=text, **excerpt(item, first, last, *key))
            for first, last, heading, text, *key in passages
        ]
    for name, (first, last, text) in notes.items():
        item = resolve(name)
        references[item["id"]] = dict(note=text, **excerpt(item, first, last))

    # A name occurrence is useful for locating the reference. The inventory
    # already resolved the type / function and namespace in the same file.
    anchors = {}
    for item in components:
        hits = {}
        for path in item["examples"] + item["tests"]:
            lines = source_lines(reference / path)
            found = next((i for i, line in enumerate(lines, 1)
                          if re.search(r"\b" + item["name"] + r"\b", line, re.I)), None)
            require(found, (item["id"], path))
            hits[path] = found
        if hits:
            anchors[item["id"]] = hits
    require(not set(chapters).intersection(references), "Conflicting reading levels")
    print(f"{len(chapters)} walkthroughs, {len(references)} short readings, "
          f"{sum(map(len, anchors.values()))} example and fixture links")
    return {"readings.json": dict(commit=PIN, license=registry["upstream"]["licenseText"],
                                   chapters=chapters, references=references, anchors=anchors),
            "walkthroughs.json": lessons}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--write", action="store_true", help="explicitly refresh readings at the same pin")
    args = parser.parse_args()
    registry = json.loads((DOCS / "axopen-components.json").read_text())
    require(registry["upstream"]["commit"] == PIN, "Review the new revision first")
    root = args.checkout.resolve()
    rebuild(root)
    for filename, data in readings(root, registry).items():
        target = CONTENT / filename
        expected = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        if args.write:
            target.write_text(expected, encoding="utf-8")
        else:
            require(target.read_text(encoding="utf-8") == expected, f"Stale {filename}")
