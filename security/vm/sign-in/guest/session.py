#!/usr/bin/python3
"""Runs in each session the check signs in to, and reports what it found."""
import json
import os
import time

import gi

gi.require_version("Gio", "2.0")
from gi.repository import Gio, GLib

from terminal import OFFERED, answers, converse

HOME = os.path.expanduser("~")
KEY_PIN = "123456"
CARD_PIN = "12345678"
os.environ.setdefault("DBUS_SESSION_BUS_ADDRESS", f"unix:path=/run/user/{os.getuid()}/bus")
with open("/var/lib/sign-in-check/scenario.json") as file:
    scenario = json.load(file)["name"]
results = []


def check(passed, label, output=""):
    results.append((label if passed or not output else f"{label}, but it wrote: {output[-300:]!r}", bool(passed)))


def sign_in_service(method, signature=None, arguments=()):
    bus = Gio.bus_get_sync(Gio.BusType.SYSTEM)
    reply = bus.call_sync("com.lantharos.SignIn1", "/com/lantharos/SignIn1", "com.lantharos.SignIn1", method,
                          GLib.Variant(signature, arguments) if signature else None, None, Gio.DBusCallFlags.NONE, 120000, None)
    return reply.unpack()


def keyring_locked():
    bus = Gio.bus_get_sync(Gio.BusType.SESSION)
    try:
        reply = bus.call_sync("com.lantharos.Keyring1", "/com/lantharos/Keyring1", "org.freedesktop.DBus.Properties", "Get",
                              GLib.Variant("(ss)", ("com.lantharos.Keyring1", "Locked")), None, Gio.DBusCallFlags.NONE, 5000, None)
        return reply.unpack()[0]
    except GLib.Error:
        return None


def unlocked_within(seconds):
    for _ in range(seconds * 4):
        if keyring_locked() is False:
            return True
        time.sleep(0.25)
    return False


def lock_signal_after(remove):
    bus = Gio.bus_get_sync(Gio.BusType.SYSTEM)
    session = os.environ.get("XDG_SESSION_ID", "")
    path = bus.call_sync("org.freedesktop.login1", "/org/freedesktop/login1", "org.freedesktop.login1.Manager", "GetSession",
                         GLib.Variant("(s)", (session,)), None, Gio.DBusCallFlags.NONE, 5000, None).unpack()[0]
    locked = []
    bus.signal_subscribe("org.freedesktop.login1", "org.freedesktop.login1.Session", "Lock", path, None,
                         Gio.DBusSignalFlags.NONE, lambda *_: locked.append(True))
    remove()
    context = GLib.MainContext.default()
    deadline = time.monotonic() + 20
    while not locked and time.monotonic() < deadline:
        context.iteration(False)
        time.sleep(0.05)
    return bool(locked)


def asked_for(name):
    """Has check.py act on `name`, such as taking the key out, and waits until it did."""
    path = os.path.join(HOME, name)
    open(path, "w").close()
    for _ in range(120):
        if not os.path.exists(path):
            return True
        time.sleep(0.5)
    return False


def offered(output):
    found = OFFERED.search(output)
    return found.group(1).split("/") if found else []


def administrator():
    """Asks for administrator rights the ways someone at the computer does, with the password off."""
    status, output = converse(["pkexec", "/usr/bin/id", "-u"], answers(way="security-key", pin=KEY_PIN))
    check(offered(output) == ["security-key", "smart-card"], "polkit offers the key and card, and not the turned-off password", output)
    check(status == 0 and "Touch your security key" in output and "\n0" in output, "pkexec allows with the key's PIN and a touch", output)
    status, output = converse(["pkexec", "/usr/bin/id", "-u"], answers(way="smart-card", pin=CARD_PIN))
    check(status == 0 and "\n0" in output, "pkexec allows with the smart card's PIN", output)
    status, output = converse(["sudo", "-k", "/usr/bin/id", "-u"], answers(pin=KEY_PIN))
    check(status == 0 and "Touch your security key" in output and "\n0" in output, "sudo asks for the PIN, then a touch", output)
    status, output = converse(["sudo", "-k", "/usr/bin/id", "-u"], answers(pin="", password="luft-vm1"))
    check(status != 0 and "Password sign-in is turned off" in output and "password for" not in output,
          "sudo never takes the password while it's turned off")
    key = sign_in_service("Methods")[0][0]
    check(not key[2], "taking a key out doesn't lock unless chosen")
    sign_in_service("SetLockOnRemoval", "(sb)", (key[0], True))
    check(sign_in_service("Methods")[0][0][2], "Settings would show the key's switch on")
    check(lock_signal_after(lambda: asked_for("remove-key")), "taking the key out locks the session once chosen")


def card_inserted():
    for _ in range(60):
        if sign_in_service("FindSmartCard")[0]:
            return True
        time.sleep(0.5)
    return False


def enroll():
    check(unlocked_within(30), "signing in with the password unlocks the keyring")
    key = sign_in_service("AddSecurityKey", "(s)", (KEY_PIN,))[0]
    check(bool(key), "a security key without a PIN is enrolled, with that PIN")
    check(card_inserted(), "the card in the emulated reader is found")
    card = sign_in_service("AddSmartCard", "(s)", (CARD_PIN,))[0]
    check(bool(card), "the emulated smart card is enrolled with its PIN")
    keys, cards, password, can_turn_off = sign_in_service("Methods")
    check(len(keys) == 1 and len(cards) == 1 and password and can_turn_off, "Settings would list both, with the password still on")
    sign_in_service("SetPasswordSignIn", "(b)", (False,))
    check(sign_in_service("Methods")[2] is False, "the password can be turned off")
    check(sign_in_service("Ways", "(u)", (os.getuid(),))[0] == ["security-key", "smart-card"], "the login screen learns the ways, best first, without the password")


PROVING = {
    "attest maker": None,
    "attest self-made": "KeyUnverified",
    "attest compromised": "KeyCompromised",
    "attest organization unlisted": "KeyUnverified",
    "attest organization": None,
    "attest model": "KeyNotAllowed",
    "attest off": None,
}


def standings():
    return [(key[2], key[3]) for key in sign_in_service("Methods")[0]]


def ways():
    return sign_in_service("Ways", "(u)", (os.getuid(),))[0]


def add_proving():
    """Adds the plugged-in key where the organization may ask it to prove its model."""
    refusal = PROVING[scenario]
    if scenario == "attest maker":
        check(standings() == [(True, "add-again")], "Settings would ask to add the key from before the policy again")
        check("security-key" not in ways(), "a key that didn't prove its model doesn't sign in")
    try:
        sign_in_service("AddSecurityKey", "(s)", (KEY_PIN,))
        error = ""
    except GLib.Error as raised:
        error = raised.message
    if refusal:
        check(f"Error.{refusal}" in error, f"the key is refused with {refusal}", error)
    else:
        check(not error, "the key is added", error)
    if scenario == "attest maker":
        check(standings() == [(True, "counts")], "adding it again replaces the old key and keeps its switch")
        check("security-key" in ways(), "the key that proved its model signs in")


def main():
    if scenario in PROVING:
        add_proving()
    elif scenario == "enrolling":
        enroll()
    elif scenario in ("security key", "smart card"):
        check(unlocked_within(30), "the keyring unlocks with what signed in, without a password")
        if scenario == "smart card":
            check(asked_for("restart-service"), "the sign-in service starts again after it crashed")
            check(lock_signal_after(lambda: open(os.path.join(HOME, "remove-card"), "w").close()),
                  "taking the card out still locks the session after the service started again")
    elif scenario == "administrator":
        administrator()
    elif scenario == "policy card":
        check(sign_in_service("Ways", "(u)", (os.getuid(),))[0] == ["smart-card"], "the login screen only offers what the policy takes")
        try:
            sign_in_service("SetPasswordSignIn", "(b)", (False,))
            check(False, "turning off the password is refused where the policy keeps it")
        except GLib.Error as error:
            check("Managed" in error.message, "turning off the password is refused as managed", error.message)
    else:
        check(True, "the session started")
    with open(os.path.join(HOME, "result.json"), "w") as output:
        json.dump(results, output)


try:
    main()
except Exception as error:  # noqa: BLE001
    results.append((f"the probe stopped: {error}", False))
    with open(os.path.join(HOME, "result.json"), "w") as output:
        json.dump(results, output)
