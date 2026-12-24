#!/usr/bin/env python3
"""Record the package and service inventory of a sealed Luft image."""

import argparse
import json
import subprocess
from pathlib import Path

MIB = 1024 * 1024
LIMITS = {"default": 6 * 1024, "nvidia": 8 * 1024}


def podman(*args):
    return subprocess.check_output(["podman", *args], text=True).strip()


def inventory(image):
    size = int(podman("image", "inspect", "--format", "{{.Size}}", image))
    files = podman(
        "run", "--rm", "--network=none", "--read-only", "--entrypoint", "/bin/bash",
        image, "-ec", """
        rpm -qa --qf '%{NAME}.%{ARCH} %{EVR}\\n'
        echo ---
        cd /usr/lib/systemd
        find system user -maxdepth 1 -name '*.service' ! -type l
        """,
    )
    packages, services = files.split("\n---\n")
    return {
        "bytes": size,
        "packages": sorted(packages.splitlines()),
        "services": sorted(services.splitlines()),
    }


def changes(label, before, after):
    for action, items in (("Added", after - before), ("Removed", before - after)):
        if items:
            print(f"\n{action} {label} ({len(items)})\n")
            for item in sorted(items):
                print(f"- `{item}`")


def packages(data):
    return {entry.split()[0] for entry in data["packages"]}


def report(image, variant, output, previous):
    current = inventory(image)
    output.mkdir(parents=True, exist_ok=True)
    name = f"{variant}.json"
    (output / name).write_text(json.dumps(current, indent=2) + "\n")
    limit = LIMITS[variant]
    size = current["bytes"] / MIB
    print(f"## Luft {variant}\n")
    print(f"{size:.1f} MiB unpacked of {limit} MiB allowed, "
          f"{len(current['packages'])} packages and {len(current['services'])} services.")
    if previous and (previous / name).is_file():
        before = json.loads((previous / name).read_text())
        print(f"Change since previous build {(current['bytes'] - before['bytes']) / MIB:+.1f} MiB.")
        changes("packages", packages(before), packages(current))
        changes("services", set(before["services"]), set(current["services"]))
    if size > limit:
        print(f"\n**{variant} image exceeds the budget by {size - limit:.1f} MiB.**")
        return False
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image")
    parser.add_argument("output", type=Path)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--with-nvidia", action="store_true")
    args = parser.parse_args()
    ok = report(args.image, "default", args.output, args.previous)
    if args.with_nvidia:
        ok &= report(args.image + "-nvidia", "nvidia", args.output, args.previous)
    raise SystemExit(0 if ok else 1)
