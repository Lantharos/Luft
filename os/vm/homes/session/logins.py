#!/usr/bin/python3
import fcntl
import os
import subprocess
import sys
import termios
import time
from pathlib import Path

LOCKED = "Your files are locked"
DONE = Path("/var/home/owner/console")
TERMINAL = "/dev/tty3"


def ssh(password, source):
    answer = Path("/run/ssh-answer")
    answer.write_text(f"#!/usr/bin/bash\necho {password}\n")
    answer.chmod(0o700)
    return subprocess.run(
        ["ssh", "-b", source, "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null",
         "-o", "PubkeyAuthentication=no", "-o", "NumberOfPasswordPrompts=1", "owner@127.0.0.1", "id", "-un"],
        env={**os.environ, "SSH_ASKPASS": str(answer), "SSH_ASKPASS_REQUIRE": "force"},
        capture_output=True, text=True, start_new_session=True, timeout=60,
    )


def shown():
    try:
        return Path("/dev/vcs3").read_bytes().decode("latin-1")
    except FileNotFoundError:
        return ""


def wait(found, what):
    until = time.monotonic() + 40
    while not found():
        assert time.monotonic() < until, f"No {what} on the console: {shown().split()}"
        time.sleep(0.2)


def write(text):
    terminal = os.open(TERMINAL, os.O_RDWR | os.O_NOCTTY)
    for letter in f"{text}\n".encode():
        fcntl.ioctl(terminal, termios.TIOCSTI, bytes([letter]))
    os.close(terminal)


def running():
    return subprocess.run(["pgrep", "-t", "tty3", "-u", "owner"], stdout=subprocess.DEVNULL).returncode == 0


def console():
    subprocess.run(["systemctl", "restart", "getty@tty3.service"], check=True)
    wait(lambda: "login:" in shown(), "login prompt")
    write("owner")
    wait(lambda: "Password:" in shown(), "password prompt")
    write("owner-password")


if sys.argv[1] == "open":
    assert ssh("incorrect", "127.0.0.2").returncode != 0
    signed_in = ssh("owner-password", "127.0.0.3")
    assert signed_in.stdout.strip() == "owner", signed_in
    console()
    wait(running, "shell")
    write("touch ~/console; exit")
    wait(DONE.exists, "sign-in")
    print("Signed in over SSH and on a console")
else:
    os.chown("/var/home/owner", 1000, 1000)
    Path("/var/home/owner/.ssh").mkdir()
    refused = ssh("owner-password", "127.0.0.4")
    assert refused.returncode != 0 and LOCKED in refused.stderr, refused
    console()
    wait(lambda: LOCKED in shown(), "refusal")
    print("SSH and consoles wait for the home")
subprocess.run(["systemctl", "stop", "getty@tty3.service"], check=True)
