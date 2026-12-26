#!/usr/bin/python3
import ctypes
import ctypes.util
import glob
import json
import os
import pwd
import shutil
import socket
import struct
import subprocess
import time

STATE = "/var/lib/sign-in-check"
PASSWORD = "luft-vm1"
KEY_PIN = "123456"
CARD_PIN = "12345678"
INSERT_CARD = "Insert your smart card"
METHOD_QUESTION = "Sign in with (fingerprint/security-key/smart-card/recovery-key/password): "
ANSWERS = {"Security key PIN: ": KEY_PIN, "Smart card PIN: ": CARD_PIN, "Password: ": PASSWORD}
READER = "08e6:4433"
POLICY = "/etc/luft/policy.d/50-sign-in-check.toml"
ATTESTATION = "/usr/share/sign-in-check/attestation"
MAKER_MODEL = "4c554654-0000-4000-8000-00000000000a"
PAM_RHOST = 4
REMOTE_HOST = b"192.0.2.7"
person = pwd.getpwnam("luft")
result_path = os.path.join(person.pw_dir, "result.json")
tally = {"passed": 0, "failed": 0}


def report(line):
    with open("/dev/kmsg", "w") as kernel_log:
        kernel_log.write(f"<2>sign-in-check: {line}\n")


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
    raise RuntimeError("greetd never started its greeter")


def exchange(connection, message):
    payload = json.dumps(message).encode()
    connection.sendall(struct.pack("=I", len(payload)) + payload)
    size = struct.unpack("=I", connection.recv(4, socket.MSG_WAITALL))[0]
    return json.loads(connection.recv(size, socket.MSG_WAITALL))


def sign_in(way, scenario, pins=None, when=None):
    """Signs in through greetd as the login screen does, and runs the probe in the session. `when` says what to do as a message shows."""
    answers = ANSWERS | (pins or {})
    with open(os.path.join(STATE, "scenario.json"), "w") as output:
        json.dump({"name": scenario}, output)
    if os.path.exists(result_path):
        os.remove(result_path)
    messages = []
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.connect(greetd_socket())
        reply = exchange(connection, {"type": "create_session", "username": person.pw_name})
        while reply["type"] == "auth_message":
            messages.append(reply["auth_message"])
            text = reply["auth_message"]
            if when and text in when:
                when[text]()
            answer = way if text == METHOD_QUESTION else answers.get(text)
            reply = exchange(connection, {"type": "post_auth_message_response", "response": answer})
        if reply["type"] != "success":
            exchange(connection, {"type": "cancel_session"})
            return False, messages
        exchange(connection, {"type": "start_session", "cmd": ["/usr/libexec/sign-in-check/session.py"], "env": []})
    for _ in range(180):
        if os.path.exists(result_path):
            break
        for request, act in REQUESTS.items():
            path = os.path.join(person.pw_dir, request)
            if os.path.exists(path):
                act()
                os.remove(path)
        time.sleep(1)
    else:
        check(False, f"{scenario}: the session reported back")
        return True, messages
    with open(result_path) as result:
        for label, passed in json.load(result):
            check(passed, f"{scenario}: {label}")
    signed_out()
    return True, messages


def systemctl(*arguments):
    return subprocess.run(["systemctl", *arguments], capture_output=True, text=True, check=False).stdout.strip()


def restart_service():
    """Kills the sign-in service as a crash would, and waits for systemd to start it again."""
    before = systemctl("show", "luft-sign-in.service", "--property=MainPID", "--value")
    systemctl("kill", "--signal=KILL", "luft-sign-in.service")
    for _ in range(100):
        time.sleep(0.2)
        now = systemctl("show", "luft-sign-in.service", "--property=MainPID", "--value")
        if systemctl("is-active", "luft-sign-in.service") == "active" and now not in ("0", before):
            return


REQUESTS = {
    "remove-card": lambda: report("remove card"),
    "remove-key": lambda: systemctl("stop", "sign-in-authenticator.service"),
    "restart-service": restart_service,
}


def remotely(password_on):
    """Runs remote.py as the person in a session logind counts as remote, as SSH's are."""
    result = os.path.join(person.pw_dir, "remote.json")
    if os.path.exists(result):
        os.remove(result)
    child = os.fork()
    if child == 0:
        pam = ctypes.CDLL(ctypes.util.find_library("pam"))
        conversation = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p)(lambda *_: 19)
        conv = (ctypes.c_void_p * 2)(ctypes.cast(conversation, ctypes.c_void_p), None)
        handle = ctypes.c_void_p()
        opened = (pam.pam_start(b"sign-in-check-remote", person.pw_name.encode(), conv, ctypes.byref(handle)) == 0
                  and pam.pam_set_item(handle, PAM_RHOST, REMOTE_HOST) == 0
                  and pam.pam_open_session(handle, 0) == 0)
        if not opened:
            os._exit(1)
        environment = {"PATH": "/usr/bin", "HOME": person.pw_dir, "USER": person.pw_name, "TERM": "xterm"}
        os.setgid(person.pw_gid)
        os.initgroups(person.pw_name, person.pw_gid)
        os.setuid(person.pw_uid)
        os.chdir(person.pw_dir)
        os.execve("/usr/libexec/sign-in-check/remote.py",
                  ["remote.py", "password-on" if password_on else "password-off"], environment)
    _, status = os.waitpid(child, 0)
    if not os.path.exists(result):
        check(False, f"the remote session ran (status {status})")
        return
    with open(result) as file:
        for label, passed in json.load(file):
            check(passed, label)


def loginctl(*arguments):
    return subprocess.run(["loginctl", *arguments, "--value"], capture_output=True, text=True, check=False).stdout.strip()


def signed_out():
    """Waits until the login screen's own session is the active one again, so the computer counts as locked."""
    for _ in range(240):
        active = loginctl("show-seat", "seat0", "--property=ActiveSession")
        gone = subprocess.run(["loginctl", "show-user", "luft"], capture_output=True, check=False).returncode != 0
        if gone and active and loginctl("show-session", active, "--property=Class") == "greeter":
            return
        time.sleep(0.5)


def read(path):
    try:
        with open(path) as file:
            return file.read().strip()
    except OSError:
        return None


def reader():
    """The emulated reader's USB device and its smart card part, as (devnum, part)."""
    for device in glob.glob("/sys/bus/usb/devices/*"):
        if f"{read(f'{device}/idVendor')}:{read(f'{device}/idProduct')}" != READER:
            continue
        parts = [part for part in glob.glob(f"{device}/*:*") if read(f"{part}/bInterfaceClass") == "0b"]
        return read(f"{device}/devnum"), parts[0] if parts else None
    return None, None


def plug_reader(how="replug"):
    """Plugs the reader in while nobody is signed in, and says whether its card part connected."""
    before, _ = reader()
    report(f"{how} reader")
    for _ in range(150):
        time.sleep(0.2)
        number, part = reader()
        if number and number != before and part:
            break
    time.sleep(3)
    _, part = reader()
    return part is not None and read(f"{part}/authorized") == "1"


def waiting_for_a_card():
    """Signs in with the reader away: plugged in while Luft waits for it, and with pcscd stopping."""
    report("unplug reader")
    for _ in range(50):
        time.sleep(0.2)
        if reader() == (None, None):
            break
    signed_in, messages = sign_in("smart-card", "card reader plugged in later", when={INSERT_CARD: lambda: report("plug reader")})
    check(signed_in and INSERT_CARD in messages, "a reader plugged in while Luft waits for the card signs in")
    report("unplug reader")
    time.sleep(3)
    asked = []

    def stop():
        asked.append(time.monotonic())
        systemctl("stop", "pcscd.socket", "pcscd.service")

    signed_in, _ = sign_in("smart-card", "pcscd stopping", when={INSERT_CARD: stop})
    check(not signed_in and asked and time.monotonic() - asked[0] < 10, "sign-in ends when pcscd stops while it waits for the card")
    systemctl("start", "pcscd.socket")
    check(plug_reader("plug"), "the reader connects again")


def denials():
    log = subprocess.run(["journalctl", "-k", "-b", "--no-pager"], capture_output=True, text=True, check=False).stdout
    return [line for line in log.splitlines() if "avc:" in line and "denied" in line]


def diagnose():
    for unit in ("luft-sign-in", "greetd", "pcscd", "luft-keyring-unlock", "portguard", "sign-in-authenticator"):
        log = subprocess.run(["journalctl", "-b", "--no-pager", "-o", "cat", "-n", "40", "-u", unit],
                             capture_output=True, text=True, check=False).stdout
        for line in log.splitlines():
            report(f"log {unit}: {line}")
    log = subprocess.run(["journalctl", "-b", "--no-pager", "-o", "cat", "-n", "30", "_SYSTEMD_USER_UNIT=luft-keyring.service"],
                         capture_output=True, text=True, check=False).stdout
    for line in log.splitlines():
        report(f"log luft-keyring: {line}")
    for command in (["cat", "/var/lib/luft-sign-in/devices"], ["ls", "-l", "/sys/bus/usb/devices"], ["opensc-tool", "--list-readers"], ["pkcs11-tool", "--module", "/usr/lib64/p11-kit-proxy.so", "--list-token-slots"]):
        found = subprocess.run(command, capture_output=True, text=True, check=False)
        for line in (found.stdout + found.stderr).splitlines():
            report(f"{command[0]}: {line}")


def decide(policy):
    os.makedirs(os.path.dirname(POLICY), exist_ok=True)
    with open(POLICY, "w") as file:
        file.write(policy)


def issuer(name):
    with open(f"/usr/share/sign-in-check/{name}.pem") as file:
        return f'[sign-in]\ncard-issuers = ["""\n{file.read()}"""]\n'


def organization():
    """Signs in under an organization's rules: only the card, and only cards its authority issued."""
    check(plug_reader(), "the card goes back in for the organization's rules")
    decide('[sign-in]\nways = ["smart-card"]\npassword-off = false\n')
    signed_in, _ = sign_in("security-key", "policy key")
    check(not signed_in, "a security key doesn't sign in where the policy only takes smart cards")
    signed_in, messages = sign_in("password", "policy password")
    check(not signed_in and "Password sign-in is turned off" in messages, "the password doesn't sign in where the policy only takes smart cards")
    signed_in, _ = sign_in("smart-card", "policy card")
    check(signed_in, "the smart card signs in where the policy only takes smart cards")
    decide(issuer("other"))
    signed_in, _ = sign_in("smart-card", "policy other issuer")
    check(not signed_in, "a card another authority issued doesn't sign in")
    decide(issuer("issuer"))
    signed_in, _ = sign_in("smart-card", "policy own issuer")
    check(signed_in, "a card the organization's authority issued signs in")
    os.remove(POLICY)


def be_model(name):
    """Makes the software key a key of model `name`, which proves it with that model's certificate."""
    shutil.copy(f"{ATTESTATION}/{name}.json", os.path.join(STATE, "model.json"))


def attestation_roots():
    with open("/usr/share/sign-in-check/attestation/organization-root.pem") as file:
        return f'key-attestation-roots = ["""\n{file.read()}"""]\n'


def proving():
    """Adds keys where the organization asks each to prove its model with its maker's certificate."""
    decide("[sign-in]\nkey-attestation = true\n")
    sign_in("password", "attest maker")
    signed_in, _ = sign_in("security-key", "attest sign-in")
    check(signed_in, "the key added again signs in where keys must prove their model")
    be_model("self-made")
    sign_in("password", "attest self-made")
    be_model("compromised")
    sign_in("password", "attest compromised")
    be_model("organization")
    sign_in("password", "attest organization unlisted")
    decide("[sign-in]\nkey-attestation = true\n" + attestation_roots())
    sign_in("password", "attest organization")
    decide(f'[sign-in]\nkey-attestation = true\nsecurity-keys = ["{MAKER_MODEL}"]\n' + attestation_roots())
    sign_in("password", "attest model")
    os.remove(POLICY)
    be_model("self-made")
    sign_in("password", "attest off")
    with open(f"/var/lib/luft-sign-in/users/{person.pw_uid}.json") as file:
        keys = json.load(file)["keys"]
    check([key["attestation"] is not None for key in keys] == [True, True, False],
          "only keys added while the organization asked keep what proved their model")


def main():
    os.makedirs(STATE, exist_ok=True)
    be_model("maker")
    report("START")
    check(not plug_reader(), "a card reader nobody enrolled waits while nobody is signed in")
    signed_in, _ = sign_in("password", "enrolling")
    check(signed_in, "the password signs in before anything else is enrolled")
    with open("/var/lib/luft-sign-in/devices") as devices:
        listed = devices.read()
    check(f"\t{READER}\t" in listed and "card-reader" in listed, "USB protection learns the enrolled card reader")
    check(plug_reader(), "the enrolled card reader connects while nobody is signed in")
    signed_in, messages = sign_in("password", "password off")
    check(not signed_in and "Password sign-in is turned off" in messages, "the password no longer signs in once turned off")
    signed_in, messages = sign_in("security-key", "wrong key PIN", {"Security key PIN: ": "000000"})
    check(not signed_in and "Wrong PIN" in messages, "a wrong security key PIN is refused")
    signed_in, messages = sign_in("security-key", "security key")
    check(signed_in and "Touch your security key" in messages, "the security key signs in after its PIN and a touch")
    signed_in, _ = sign_in("security-key", "administrator")
    check(signed_in, "the key signs in to ask for administrator rights")
    systemctl("start", "sign-in-authenticator.service")
    remotely(password_on=False)
    signed_in, _ = sign_in("smart-card", "smart card")
    check(signed_in, "the smart card signs in after its PIN")
    waiting_for_a_card()
    subprocess.run(["/usr/libexec/luft-sign-in", "allow-password", "luft"], check=True)
    signed_in, _ = sign_in("password", "password again")
    check(signed_in, "allowing the password again from a root shell brings it back")
    remotely(password_on=True)
    organization()
    proving()
    if tally["failed"]:
        diagnose()
    found = denials()
    for line in found:
        report(f"denial: {line}")
    check(not found, "SELinux denied nothing")
    report(f"DONE passed={tally['passed']} failed={tally['failed']}")
    subprocess.run(["systemctl", "poweroff"], check=False)


try:
    main()
except Exception as error:  # noqa: BLE001
    report(f"FAILED: the check stopped: {error}")
    diagnose()
    report(f"DONE passed={tally['passed']} failed={tally['failed'] + 1}")
    subprocess.run(["systemctl", "poweroff"], check=False)
