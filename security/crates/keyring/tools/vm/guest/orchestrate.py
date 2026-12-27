#!/usr/bin/python3
import glob
import json
import os
import pwd
import socket
import struct
import subprocess
import time
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = "/run/keyring-test"
PASSWORD = "luft-vm1"
person = pwd.getpwnam("luft")
FINGER = "/run/luft-vm-fingerprint/finger"
VERIFYING = "/run/luft-vm-fingerprint/verifying"
PRINT = Path("/var/lib/fprint", person.pw_name, "vm/0/7")
METHOD_QUESTION = "Sign in with (fingerprint/security-key/smart-card/password): "
FINGERPRINT_QUESTION = "Touch the fingerprint reader, or type password: "
result_path = os.path.join(STATE, "result.json")
tally = {"passed": 0, "failed": 0}


def report(line):
    with open("/dev/kmsg", "w") as kernel_log:
        kernel_log.write(f"<2>keyring-test: {line}\n")


def check(passed, label):
    tally["passed" if passed else "failed"] += 1
    report(f"{'ok' if passed else 'FAILED'}: {label}")


def greetd_socket():
    for _ in range(120):
        for environ in glob.glob("/proc/[0-9]*/environ"):
            try:
                with open(environ, "rb") as file:
                    variables = file.read().split(b"\0")
            except OSError:
                continue
            for variable in variables:
                if variable.startswith(b"GREETD_SOCK="):
                    return variable.split(b"=", 1)[1].decode()
        time.sleep(1)
    status = subprocess.run(
        ["journalctl", "-b", "-u", "greetd", "--no-pager", "-n", "30"], capture_output=True, text=True, check=False
    ).stdout
    raise RuntimeError("greetd never started its greeter\n" + status)


def exchange(connection, message):
    payload = json.dumps(message).encode()
    connection.sendall(struct.pack("=I", len(payload)) + payload)
    size = struct.unpack("=I", connection.recv(4, socket.MSG_WAITALL))[0]
    return json.loads(connection.recv(size, socket.MSG_WAITALL))


def answer(message, method):
    text = message["auth_message"]
    if text == METHOD_QUESTION:
        return "password" if method == "password" else "fingerprint"
    if text == FINGERPRINT_QUESTION:
        return "password" if method == "switch" else "fingerprint"
    return PASSWORD if message["auth_message_type"] == "secret" else None


def signed_out():
    for _ in range(120):
        state = subprocess.run(
            ["loginctl", "show-user", person.pw_name, "--property=State", "--value"],
            capture_output=True, text=True, check=False,
        ).stdout.strip()
        if state not in ("active", "online"):
            return True
        time.sleep(0.25)
    return False


def login(method, scenario, finger=None):
    with open(os.path.join(STATE, "scenario.json"), "w") as output:
        json.dump({"name": scenario}, output)
    with open(FINGER, "w") as reader:
        reader.write(finger or ("match" if method == "fingerprint" else "none"))
    for leftover in (result_path, VERIFYING):
        if os.path.exists(leftover):
            os.remove(leftover)
    messages = []
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.connect(greetd_socket())
        reply = exchange(connection, {"type": "create_session", "username": person.pw_name})
        while reply["type"] == "auth_message":
            messages.append(reply)
            reply = exchange(connection, {"type": "post_auth_message_response", "response": answer(reply, method)})
        signed_in = reply["type"] == "success"
        check(signed_in, f"{scenario}: signing in with a {method} works")
        if method == "fingerprint":
            check(not any(message["auth_message_type"] == "secret" for message in messages), f"{scenario}: no password was asked for")
        elif method == "password":
            check(not os.path.exists(VERIFYING), f"{scenario}: the password is checked without asking the reader")
        else:
            check(os.path.exists(VERIFYING), f"{scenario}: the reader was waiting when the password was chosen")
        if not signed_in:
            return
        PRINT.parent.mkdir(parents=True, exist_ok=True)
        PRINT.touch()
        exchange(connection, {"type": "start_session", "cmd": [os.path.join(HERE, "probe.py")], "env": []})
    for _ in range(180):
        if os.path.exists(result_path):
            break
        time.sleep(1)
    else:
        check(False, f"{scenario}: the session reported back")
        return
    with open(result_path) as result:
        outcome = json.load(result)
    for label, passed in outcome:
        check(passed, f"{scenario}: {label}")
    check(signed_out(), f"{scenario}: the session ended")


def extend_secure_boot_state():
    subprocess.run(["/usr/lib/systemd/systemd-pcrextend", "--pcr=7", "keyring-check"], check=True)


def unlock_socket_label():
    with socket.socket(socket.AF_UNIX) as unlock:
        unlock.connect("/run/luft-keyring/unlock")
        return unlock.getsockopt(socket.SOL_SOCKET, socket.SO_PEERSEC, 256).rstrip(b"\0").decode()


def denials():
    log = subprocess.run(["journalctl", "-k", "-b", "--no-pager"], capture_output=True, text=True, check=False).stdout
    return [line for line in log.splitlines() if "avc:" in line and "denied" in line]


def diagnose():
    for prompts in sorted(glob.glob(os.path.join(person.pw_dir, "prompts-*.log"))):
        with open(prompts) as log:
            lines = log.read().splitlines()
        for line in lines[-6:]:
            report(f"prompt {os.path.basename(prompts)}: {line[:300]}")
    for selector in (["-u", "luft-keyring-unlock"], ["_SYSTEMD_USER_UNIT=luft-keyring.service"], ["-u", "greetd"]):
        log = subprocess.run(
            ["journalctl", "-b", "--no-pager", "-o", "cat", "-n", "25", *selector],
            capture_output=True,
            text=True,
            check=False,
        ).stdout
        for line in log.splitlines():
            report(f"log {selector[-1]}: {line}")


def main():
    if os.path.exists("/dev/tpmrm0"):
        mode = "tpm"
    elif os.path.exists(f"/var/lib/luft-keyring/{person.pw_uid}.seal"):
        mode = "gone"
    else:
        mode = "none"
    os.makedirs(STATE)
    os.chown(STATE, person.pw_uid, person.pw_gid)
    report(f"LUFT-KEYRING-VM START {mode}")
    if mode == "tpm":
        login("password", "first sign-in")
        check(
            os.path.exists(f"/var/lib/luft-keyring/{person.pw_uid}.seal"),
            "the security chip holds a seal for the person",
        )
        check(
            ":luft_keyring_unlock_t:" in unlock_socket_label(),
            "the unlock socket belongs to the unlock service's own SELinux domain",
        )
        login("fingerprint", "fingerprint sign-in")
        login("password", "password with a finger enrolled", finger="idle")
        login("switch", "switching to the password while the reader waits", finger="idle")
        login("fingerprint", "fingerprint after switching")
        extend_secure_boot_state()
        login("fingerprint", "startup changed")
        login("fingerprint", "fingerprint after resealing")
        login("password", "choosing a PIN")
        login("fingerprint", "fingerprint with a PIN")
    elif mode == "gone":
        login("password", "chip gone")
        login("fingerprint", "fingerprint without a chip")
    else:
        login("password", "first sign-in without a chip")
        login("fingerprint", "fingerprint without a chip")
    if tally["failed"]:
        diagnose()
    found = denials()
    for line in found:
        report(f"denial: {line}")
    check(not found, "SELinux denied nothing")
    report(f"LUFT-KEYRING-VM DONE passed={tally['passed']} failed={tally['failed']}")
    subprocess.run(["systemctl", "poweroff"], check=False)


try:
    main()
except Exception as error:  # noqa: BLE001
    report(f"FAILED: the test stopped: {error}")
    report(f"LUFT-KEYRING-VM DONE passed={tally['passed']} failed={tally['failed'] + 1}")
    subprocess.run(["systemctl", "poweroff"], check=False)
