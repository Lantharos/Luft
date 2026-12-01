"""Runs a program on a terminal of its own, as someone typing at it would, and answers its prompts."""
import os
import pty
import re
import select
import time

OFFERED = re.compile(r"Confirm with \(([a-z/-]+)\): ")
CONFIRM = re.compile(OFFERED.pattern + "$")
PINS = ("Security key PIN: ", "Smart card PIN: ")
ESCAPES = re.compile(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;]*[A-Za-z]")


def answers(way=None, pin=None, password=None):
    """Replies to the sign-in rules' prompts: which way, the PIN, and the password."""
    def reply(line):
        if CONFIRM.search(line):
            return way
        if line.endswith(PINS):
            return pin
        if line.endswith("Password: ") or re.search(r"\[sudo\] password for \w+: $", line):
            return password
        return None
    return reply


def converse(command, reply, patience=90):
    """Runs `command` and gives each prompt it ends its output with the answer `reply` has for it.
    Returns its exit status and everything it wrote."""
    pid, terminal = pty.fork()
    if pid == 0:
        os.execvp(command[0], command)
    output = ""
    answered = 0
    deadline = time.monotonic() + patience
    while time.monotonic() < deadline:
        ready, _, _ = select.select([terminal], [], [], 0.5)
        if not ready:
            continue
        try:
            data = os.read(terminal, 4096)
        except OSError:
            break
        if not data:
            break
        output += data.decode(errors="replace")
        answer = reply(output[answered:].rsplit("\n", 1)[-1])
        if answer is not None:
            os.write(terminal, f"{answer}\n".encode())
            answered = len(output)
    else:
        os.kill(pid, 9)
    _, status = os.waitpid(pid, 0)
    os.close(terminal)
    return os.waitstatus_to_exitcode(status), ESCAPES.sub("", output)
