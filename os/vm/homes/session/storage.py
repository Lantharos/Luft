#!/usr/bin/python3
import json
import os
import socket
import struct
import subprocess
import sys
import time
from pathlib import Path

from gi.repository import Gio, GLib

USER = "second"
HOME = Path("/var/home") / USER
MACHINE = Path("/run/trustd/machine")
PASSWORD = "second-password"
NEW_PASSWORD = "vessel-marble-71-orchard"
NEW_KEY = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"
DEVICE = "123456781234567812345678"
SECRET = b"01234567890123456789012345678901"


def attempt(*command, given=""):
    data = given if isinstance(given, bytes) else given.encode()
    return subprocess.run(command, input=data).returncode == 0


def encryption(*command, given=()):
    return attempt("trustctl", "encryption", *command, given="".join(f"{line}\n" for line in given))


def use_device(secret):
    return attempt("trustctl", "encryption", "login", "--authenticator", DEVICE, "--", USER, given=secret)


def change_device(uid, operation, secret=b"", answer=b""):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as stream:
        stream.connect("/run/trustd/password")
        stream.sendall(operation + struct.pack("!I", uid) + DEVICE.encode() + secret)
        if answer:
            assert stream.recv(1) == b"R"
            stream.sendall(answer)
        return stream.recv(1) == b"D"


def change_password():
    passwords = Gio.UnixFDList()
    for password in (PASSWORD, NEW_PASSWORD):
        given = os.memfd_create("password")
        os.write(given, password.encode())
        os.lseek(given, 0, os.SEEK_SET)
        passwords.append(given)
        os.close(given)
    service = "com.lantharos.Password1"
    Gio.bus_get_sync(Gio.BusType.SYSTEM).call_with_unix_fd_list_sync(
        service, "/com/lantharos/Password1", service, "ChangePassword",
        GLib.Variant("(hh)", (0, 1)), None, Gio.DBusCallFlags.NONE, 120000, passwords, None,
    )


def opened():
    return HOME.is_mount() and (HOME / "document").read_text() == "private"


def leave(uid, mapping):
    assert encryption("logout", str(uid)) and not HOME.is_mount()
    subprocess.run(["udevadm", "wait", "--removed", "--timeout=30", mapping], check=True)


def credentials(uid, account, mapping):
    assert encryption("login", USER, given=[PASSWORD])
    (HOME / "document").write_text("private")
    assert not change_device(uid, b"A", b"1" * 32, b"N")
    assert change_device(uid, b"A", SECRET, b"Y")
    subprocess.run([sys.argv[0], "change-password"], user=USER, group=USER, extra_groups=[], check=True)
    leave(uid, mapping)
    assert not encryption("login", USER, given=[PASSWORD])
    assert not encryption("open-account", "/dev/vda3", account, "stale", given=[PASSWORD])
    assert encryption("login", USER, given=[NEW_PASSWORD]) and opened()
    leave(uid, mapping)
    print("Changed the password of an encrypted home")

    assert not use_device(b"1" * 32) and not HOME.is_mount()
    assert use_device(SECRET) and opened()
    assert change_device(uid, b"R")
    leave(uid, mapping)
    assert not use_device(SECRET) and not HOME.is_mount()
    print("Revoked an authenticator")


def held(uid, mapping):
    assert encryption("login", USER, given=[NEW_PASSWORD])
    holder = subprocess.Popen(["unshare", "--mount", "--propagation", "private", "sleep", "infinity"])
    while Path(f"/proc/{holder.pid}/comm").read_text().strip() != "sleep":
        time.sleep(0.1)
    assert encryption("logout", str(uid))
    assert Path(mapping).exists() and not HOME.is_mount()
    assert not encryption("login", USER, given=["owner-password"]) and not HOME.is_mount()
    assert encryption("login", USER, given=[NEW_PASSWORD]) and opened()
    holder.kill()
    holder.wait()
    leave(uid, mapping)
    print("Opened a home that was still held")


def recovery(uid, account, mapping, owner_key, key):
    image = MACHINE / "homes" / f"{account}.home"

    def opens(phrase):
        return attempt("cryptsetup", "open", "--test-passphrase", "--key-file", "-", image, given=phrase)

    assert not encryption("reset-login", USER, given=[owner_key, "unexpected-password"])
    assert encryption("login", USER, given=[NEW_PASSWORD])
    assert opens(key)
    assert encryption("replace-personal-key", str(uid), given=[NEW_PASSWORD, NEW_KEY])
    assert opens(NEW_KEY) and not opens(key)
    leave(uid, mapping)
    assert not encryption("reset-login", USER, given=[key, "unexpected-password"])
    print("Replaced a personal recovery key")


def refuse_removal(account, other, owner_key):
    assert not encryption("retire-home", "--authorize", "owner", USER, other, given=[owner_key])
    assert not encryption("retire-home", "--authorize", USER, USER, account, given=[NEW_KEY])
    assert not encryption("retire-home", "--authorize", "owner", USER, account, given=[NEW_KEY])
    print("Kept a home without the right authorization")


def retired(account):
    archive = MACHINE / "retired" / f"{account}.home"
    folder = Path("/run/archived")
    folder.mkdir()
    assert attempt("cryptsetup", "open", "--key-file", "-", archive, "archived", given=NEW_KEY)
    subprocess.run(["mount", "-o", "ro,nosuid,nodev", "/dev/mapper/archived", folder], check=True)
    assert (folder / "home/document").read_text() == "private"
    subprocess.run(["umount", folder], check=True)
    subprocess.run(["cryptsetup", "close", "archived"], check=True)
    folder.rmdir()
    assert not encryption("open-account", "/dev/vda3", account, "retired", given=[NEW_PASSWORD])
    print("Opened a removed home with its recovery key")


def identity(uid):
    return json.loads(Path(f"/var/lib/luft-accounts/{uid}").read_text())["id"]


match sys.argv[1:]:
    case ["change-password"]:
        change_password()
    case ["retired", account]:
        retired(account)
    case ["check", uid, owner_key, key]:
        account = identity(uid)
        mapping = f"/dev/mapper/luft-home-{account}"
        credentials(int(uid), account, mapping)
        held(int(uid), mapping)
        recovery(int(uid), account, mapping, owner_key, key)
        refuse_removal(account, identity(1000), owner_key)
