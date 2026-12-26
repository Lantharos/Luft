#!/usr/bin/python3
import json
import os
import socket
import struct
import syslog


def exchange(connection, **message):
    payload = json.dumps(message).encode()
    connection.sendall(struct.pack("=I", len(payload)) + payload)
    size = struct.unpack("=I", connection.recv(4, socket.MSG_WAITALL))[0]
    return json.loads(connection.recv(size, socket.MSG_WAITALL))


def login(boot, other_phrase=False, user="owner"):
    security_key = "luft.use-key" in boot
    card = "luft.use-card" in boot
    recovery = "luft.recover" in boot
    fingerprint = "luft.fingerprint" in boot
    gate = "luft.migration-gate" in boot
    expected = 0 if fingerprint or "luft.verify-key" in boot else 1 + int(recovery)
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.connect(os.environ["GREETD_SOCK"])
        reply = exchange(connection, type="create_session", username=user)
        prompts = 0
        renewed = None
        while reply["type"] == "auth_message":
            if reply["auth_message"].startswith("Sign in with ("):
                if fingerprint:
                    response = "fingerprint"
                elif card:
                    response = "smart-card"
                else:
                    response = "security-key" if security_key else "password"
            elif (gate or "luft.install-owner" in boot) and reply["auth_message"].startswith(("luft-migration:save:", "luft-managed:save:")):
                saved = reply["auth_message"].split(":")[-1]
                assert len(saved.split()) == 12
                response = "continue"
            elif (gate or "luft.install-owner" in boot) and reply["auth_message"] == "Confirm personal recovery key: ":
                response = saved
            elif gate and user == "guest" and reply["auth_message"] == "luft-migration:waiting:owner" and not renewed:
                renewed = saved
                response = "new-key"
            elif gate and user == "guest" and reply["auth_message"] == "luft-migration:waiting:owner":
                assert saved != renewed
                reply = exchange(connection, type="post_auth_message_response", response="later")
                assert reply["type"] == "success", reply
                exchange(connection, type="cancel_session")
                return
            elif gate and user == "newcomer" and reply["auth_message"] == "luft-migration:unsupported":
                reply = exchange(connection, type="post_auth_message_response", response="later")
                assert reply["type"] == "success", reply
                exchange(connection, type="cancel_session")
                return
            elif gate and reply["auth_message"] == "luft-migration:encrypt":
                assert "luft.plain" in boot and user == "owner" and prompts == 1
                reply = exchange(connection, type="post_auth_message_response", response="continue")
                assert reply["auth_message"] == "luft-migration:failed", reply
                assert exchange(connection, type="cancel_session")["type"] == "success"
                syslog.syslog("Migration cancelled")
                return
            elif gate and reply["auth_message"].startswith("luft-migration:settings:"):
                response = "continue"
            elif gate and reply["auth_message"] == "luft-migration:prepare":
                assert "luft.plain" not in boot
                assert user == "owner"
                assert prompts == 1
                response = "continue"
            elif gate and reply["auth_message"] == "Disk recovery key: ":
                assert reply["auth_message_type"] == "secret"
                response = "letter advice cage absurd amount doctor acoustic avoid letter advice cage above"
            elif gate and reply["auth_message"] == "Check the disk recovery key: ":
                assert reply["auth_message_type"] == "secret"
                reply = exchange(connection, type="post_auth_message_response",
                                 response="legal winner thank year wave sausage worth useful legal winner thank yellow")
                assert reply["auth_message"] == "luft-migration:failed", reply
                reply = exchange(connection, type="cancel_session")
                assert reply["type"] == "success", reply
                syslog.syslog("Migration cancelled")
                return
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
                    response = f"{user}-password"
            else:
                response = None
            reply = exchange(connection, type="post_auth_message_response", response=response)
        assert not gate, reply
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
    if "luft.migration-gate" in boot:
        login(boot, user="newcomer")
        login(boot, user="guest")
    if "luft.recover" in boot:
        login(boot, other_phrase=True)
    login(boot)
except Exception:
    if "luft.migration-gate" in boot:
        raise
    with open("/run/login-result", "w") as result:
        print("failed", file=result)
    raise
