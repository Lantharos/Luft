#!/usr/bin/python3
"""Runs in a session logind counts as remote, as SSH's are, and asks for administrator rights there."""
import json
import os

from terminal import answers, converse

KEY_PIN = "123456"
PASSWORD = "luft-vm1"
results = []


def check(passed, label, output=""):
    results.append((label if passed or not output else f"{label}, but it wrote: {output[-300:]!r}", bool(passed)))


status, output = converse(["sudo", "-k", "/usr/bin/id", "-u"], answers(pin=KEY_PIN, password=PASSWORD))
check("Security key PIN" not in output, "sudo over the network never asks for the plugged-in key", output)
check(status == 0 and "\n0" in output, "sudo over the network takes the password", output)
with open(os.path.join(os.path.expanduser("~"), "remote.json"), "w") as file:
    json.dump(results, file)
