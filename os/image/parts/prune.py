#!/usr/bin/env python3
"""List local Luft build parts older than two weeks, keeping the latest two of each."""

import argparse
import json
import re
import subprocess
import time
from collections import defaultdict

REPOSITORY = "localhost/luft-parts"
KEEP_DAYS = 14
KEEP_BUILDS = 2


def candidates():
    images = subprocess.check_output(["podman", "images", "--format", "json", REPOSITORY])
    groups = defaultdict(list)
    for image in json.loads(images):
        for tag in image["Names"]:
            match = re.fullmatch(r"localhost/luft-parts:([a-z0-9-]+)-[a-f0-9]{32}", tag)
            if match:
                groups[match[1]].append((image["Created"], tag))
    cutoff = time.time() - KEEP_DAYS * 86400
    for builds in groups.values():
        for created, tag in sorted(builds, reverse=True)[KEEP_BUILDS:]:
            if created < cutoff:
                yield tag


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Remove the listed part tags")
    args = parser.parse_args()
    tags = sorted(candidates())
    if args.apply and tags:
        subprocess.run(["podman", "image", "rm", "--no-prune", *tags], check=True)
    else:
        for tag in tags:
            print(tag)
        print(f"{len(tags)} old build parts. No images removed.")
