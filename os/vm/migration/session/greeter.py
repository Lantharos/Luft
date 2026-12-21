#!/usr/bin/python3
import json
import os
import socket
import struct


def exchange(connection, **message):
    payload = json.dumps(message).encode()
    connection.sendall(struct.pack("=I", len(payload)) + payload)
    size = struct.unpack("=I", connection.recv(4, socket.MSG_WAITALL))[0]
    return json.loads(connection.recv(size, socket.MSG_WAITALL))


def login():
    boot = open("/proc/cmdline").read().split()
    security_key = "luft.use-key" in boot
    recovery = "luft.recover" in boot
    expected = 0 if "luft.verify-key" in boot else 1 + int(recovery)
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.connect(os.environ["GREETD_SOCK"])
        reply = exchange(connection, type="create_session", username="owner")
        prompts = 0
        while reply["type"] == "auth_message":
            if reply["auth_message"].startswith("Sign in with ("):
                response = "security-key" if security_key else "password"
            elif reply["auth_message_type"] == "secret":
                prompts += 1
                assert prompts <= expected
                if recovery and prompts == 1:
                    assert reply["auth_message"].startswith("Recovery key:"), reply
                    response = "legal winner thank year wave sausage worth useful legal winner thank yellow"
                elif security_key:
                    assert "security key pin" in reply["auth_message"].lower(), reply
                    response = "123456"
                else:
                    response = "owner-password"
            else:
                response = None
            reply = exchange(connection, type="post_auth_message_response", response=response)
        assert prompts == expected and reply["type"] == "success", reply
        reply = exchange(connection, type="start_session", cmd=["/usr/libexec/login-probe"], env=[])
        assert reply["type"] == "success", reply


try:
    if os.path.exists("/run/greetd/signed-out"):
        os.execl("/usr/bin/sleep", "sleep", "infinity")
    login()
except Exception:
    with open("/run/login-result", "w") as result:
        print("failed", file=result)
    raise
