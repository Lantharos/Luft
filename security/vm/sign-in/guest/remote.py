#!/usr/bin/python3
"""Runs in a session logind counts as remote, as SSH's are, and asks for administrator rights there."""
import json
import os
import sys

from terminal import answers, converse

KEY_PIN = "123456"
PASSWORD = "luft-vm1"
password_on = sys.argv[1] == "password-on"
results = []


def check(passed, label, output=""):
    results.append((label if passed or not output else f"{label}, but it wrote: {output[-300:]!r}", bool(passed)))


status, output = converse(["sudo", "-k", "/usr/bin/id", "-u"], answers(pin=KEY_PIN, password=PASSWORD))
check("Security key PIN" not in output, "sudo over the network never asks for the plugged-in key", output)
if password_on:
    check(status == 0 and "\n0" in output, "sudo over the network takes the password while it's on", output)
else:
    check(status != 0 and "Password sign-in is turned off" in output, "sudo over the network refuses with the password off", output)
    status, output = converse(["pkexec", "/usr/bin/id", "-u"], answers(way="security-key", pin=KEY_PIN, password=PASSWORD))
    check(status != 0 and "Security key PIN" not in output and "Confirm with" not in output,
          "pkexec over the network offers no key or card with the password off")
with open(os.path.join(os.path.expanduser("~"), "remote.json"), "w") as file:
    json.dump(results, file)
