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


def login(boot, other_phrase=False):
    security_key = "luft.use-key" in boot
    card = "luft.use-card" in boot
    recovery = "luft.recover" in boot
    fingerprint = "luft.fingerprint" in boot
    expected = 0 if fingerprint or "luft.verify-key" in boot else 1 + int(recovery)
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.connect(os.environ["GREETD_SOCK"])
        reply = exchange(connection, type="create_session", username="owner")
        prompts = 0
        while reply["type"] == "auth_message":
            if reply["auth_message"].startswith("Sign in with ("):
                if fingerprint:
                    response = "fingerprint"
                elif card:
                    response = "smart-card"
                else:
                    response = "security-key" if security_key else "password"
            elif "luft.install-owner" in boot and reply["auth_message"].startswith("luft-managed:save:"):
                saved = reply["auth_message"].split(":")[-1]
                assert len(saved.split()) == 12
                response = "continue"
            elif "luft.install-owner" in boot and reply["auth_message"] == "Confirm personal recovery key: ":
                response = saved
            elif fingerprint and reply["auth_message"].startswith("Touch the fingerprint reader"):
                response = ""
            elif reply["auth_message_type"] == "secret":
                prompts += 1
                assert prompts <= (1 if other_phrase else expected)
                if recovery and prompts == 1:
                    assert reply["auth_message"].startswith("Recovery key:"), reply
                    response = ("letter advice cage absurd amount doctor acoustic avoid letter advice cage above"
                                if other_phrase else "legal winner thank year wave sausage worth useful legal winner thank yellow")
                elif card:
                    assert "smart card pin" in reply["auth_message"].lower(), reply
                    response = "12345678"
                elif security_key:
                    assert "security key pin" in reply["auth_message"].lower(), reply
                    response = "123456"
                else:
                    response = "owner-password"
            else:
                response = None
            reply = exchange(connection, type="post_auth_message_response", response=response)
        if other_phrase:
            assert prompts == 1 and reply["type"] == "error", reply
            exchange(connection, type="cancel_session")
            return
        assert prompts == expected and reply["type"] == "success", reply
        reply = exchange(connection, type="start_session", cmd=["/usr/libexec/login-probe"], env=[])
        assert reply["type"] == "success", reply


try:
    if os.path.exists("/run/greetd/signed-out"):
        os.execl("/usr/bin/sleep", "sleep", "infinity")
    boot = open("/proc/cmdline").read().split()
    if "luft.recover" in boot:
        login(boot, other_phrase=True)
    login(boot)
except Exception:
    with open("/run/login-result", "w") as result:
        print("failed", file=result)
    raise
