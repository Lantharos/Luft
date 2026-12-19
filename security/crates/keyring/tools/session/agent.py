import base64
import os
import shutil
import signal
import socket
import struct
import subprocess
import time

POST_QUANTUM = "mlkem768x25519-sha256"
ED25519 = "ssh-ed25519"
HYBRID = "ssh-mldsa44-ed25519"
SIGN_REQUEST = 13
SIGN_RESPONSE = 14


def signs(environment, folder, public_key, name):
    message = os.path.join(folder, f"{name}.txt")
    with open(message, "w") as output:
        output.write("hello from the keyring\n")
    signed = subprocess.run(
        ["ssh-keygen", "-Y", "sign", "-f", public_key, "-n", "luft", message],
        env=environment,
        capture_output=True,
        timeout=60,
        check=False,
    )
    if signed.returncode != 0:
        return False
    with open(public_key) as key, open(os.path.join(folder, "allowed"), "w") as allowed:
        allowed.write("person@luft " + key.read())
    with open(message) as data:
        verified = subprocess.run(
            [
                "ssh-keygen",
                "-Y",
                "verify",
                "-f",
                os.path.join(folder, "allowed"),
                "-I",
                "person@luft",
                "-n",
                "luft",
                "-s",
                message + ".sig",
            ],
            stdin=data,
            capture_output=True,
            check=False,
        )
    return verified.returncode == 0


def free_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def ssh_options(server):
    options = {
        "IdentitiesOnly": "yes",
        "KexAlgorithms": POST_QUANTUM,
        "HostKeyAlgorithms": HYBRID,
        "PubkeyAcceptedAlgorithms": f"{HYBRID},{ED25519}",
        "BatchMode": "yes",
        "StrictHostKeyChecking": "no",
        "UserKnownHostsFile": os.path.join(server, "known_hosts"),
    }
    return [argument for name, value in options.items() for argument in ("-o", f"{name}={value}")]


def signs_in(environment, folder, public_key, algorithm):
    server = os.path.join(folder, f"server-{algorithm}")
    os.makedirs(server)
    host_key = os.path.join(server, "host")
    subprocess.run(["ssh-keygen", "-q", "-t", "mldsa44-ed25519", "-N", "", "-f", host_key], check=True)
    shutil.copy(public_key, os.path.join(server, "authorized_keys"))
    port = free_port()
    config = os.path.join(server, "sshd_config")
    with open(config, "w") as output:
        output.write(
            f"Port {port}\nListenAddress 127.0.0.1\nHostKey {host_key}\nPidFile none\n"
            f"UsePAM no\nStrictModes no\nAuthorizedKeysFile {server}/authorized_keys\n"
            f"KexAlgorithms {POST_QUANTUM}\nHostKeyAlgorithms {HYBRID}\nPubkeyAcceptedAlgorithms {algorithm}\n"
        )
    sshd = subprocess.Popen(["/usr/sbin/sshd", "-D", "-e", "-f", config], stderr=subprocess.PIPE, text=True)
    try:
        for line in sshd.stderr:
            if "Server listening" in line:
                break
        signed_in = subprocess.run(
            ["ssh", "-F", "none", "-p", str(port), "-i", public_key, *ssh_options(server), "127.0.0.1", "echo signed in"],
            env=environment,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
    finally:
        sshd.terminate()
        sshd.wait()
    return signed_in.stdout.strip() == "signed in"


def agent_pid(environment):
    with socket.socket(socket.AF_UNIX) as agent:
        agent.connect(environment["SSH_AUTH_SOCK"])
        credentials = agent.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, struct.calcsize("3i"))
        return struct.unpack("3i", credentials)[0]


def sign_unidentified(environment, public_key):
    ours, theirs = socket.socketpair()
    daemon = agent_pid(environment)
    os.kill(daemon, signal.SIGSTOP)
    try:
        if os.fork() == 0:
            agent = socket.socket(socket.AF_UNIX)
            agent.connect(environment["SSH_AUTH_SOCK"])
            socket.send_fds(theirs, [b"x"], [agent.fileno()])
            os._exit(0)
        os.wait()
    finally:
        os.kill(daemon, signal.SIGCONT)
    _, (descriptor,), _, _ = socket.recv_fds(ours, 1, 1)
    with open(public_key) as key:
        blob = base64.b64decode(key.read().split()[1])
    request = bytes([SIGN_REQUEST]) + packed(blob) + packed(b"hello") + struct.pack(">I", 0)
    with socket.socket(fileno=descriptor) as agent:
        agent.sendall(packed(request))
        (length,) = struct.unpack(">I", agent.recv(4, socket.MSG_WAITALL))
        return agent.recv(length, socket.MSG_WAITALL)[0] == SIGN_RESPONSE


def packed(data):
    return struct.pack(">I", len(data)) + data


def exercise_agent(session, check, login):
    script, requests, lock = session.script, session.requests, session.lock
    environment = dict(
        session.environment, SSH_AUTH_SOCK=os.path.join(session.environment["XDG_RUNTIME_DIR"], "luft-keyring/ssh")
    )
    folder = os.path.join(session.root, "ssh")
    os.makedirs(folder)
    for kind in ("ed25519", "ecdsa", "mldsa44-ed25519"):
        key = os.path.join(folder, kind)
        subprocess.run(["ssh-keygen", "-q", "-t", kind, "-N", "", "-C", f"{kind} key", "-f", key], check=True)
        subprocess.run(["ssh-add", "-q", key], env=environment, check=True, capture_output=True)
        os.remove(key)
        check(signs(environment, folder, key + ".pub", kind), f"the agent signs with an added {kind} key")
    listed = subprocess.run(["ssh-add", "-l"], env=environment, capture_output=True, text=True, check=False).stdout
    check(
        all(f"{kind} key" in listed for kind in ("ed25519", "ecdsa", "mldsa44-ed25519")),
        "the agent lists the keys it keeps",
    )

    def public_keys():
        return subprocess.run(
            ["ssh-add", "-L"], env=environment, capture_output=True, text=True, timeout=60, check=False
        ).stdout

    lock()
    script(passwords=[login], access="allow")
    asked = len(requests("password"))
    check(
        "ed25519 key" in public_keys() and len(requests("password")) == asked + 1,
        "listing keys while the keyring is locked asks for the password, then lists them",
    )
    lock()
    script(passwords=[], access="allow")
    asked = len(requests("password"))
    check(
        "no identities" in public_keys() and len(requests("password")) == asked + 1, "a dismissed unlock lists no keys"
    )
    check(
        "no identities" in public_keys() and len(requests("password")) == asked + 1,
        "listing again right after a dismissal doesn't ask again",
    )
    script(passwords=[login], access="allow")
    subprocess.run(
        ["secret-tool", "lookup", "network", "home"], env=environment, capture_output=True, timeout=60, check=False
    )
    check("ed25519 key" in public_keys(), "keys are listed again once the keyring is unlocked")

    confirmed = os.path.join(folder, "confirmed")
    subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "careful key", "-f", confirmed], check=True)
    subprocess.run(["ssh-add", "-q", "-c", confirmed], env=environment, check=True, capture_output=True)
    script(access="deny", remember=False)
    check(
        not signs(environment, folder, confirmed + ".pub", "refused"),
        "a key that asks first isn't used when the person says no",
    )
    check("SSH key" in requests("access")[-1]["request"]["title"], "using a careful key asks the person")
    script(access="allow", remember=False)
    check(signs(environment, folder, confirmed + ".pub", "confirmed"), "a key that asks first signs once allowed")
    script(access="allow", remember=True)
    asked = len(requests("access"))
    check(
        sign_unidentified(environment, confirmed + ".pub")
        and not requests("access")[-1]["request"].get("remember")
        and sign_unidentified(environment, confirmed + ".pub")
        and len(requests("access")) == asked + 2,
        "a program that can't be identified is never offered to be remembered",
    )

    asked = len(session.confirmations())
    made = session.manager("generate", "Laptop", "ed25519")
    check(made.startswith("SHA256:"), "Settings makes a new key in the keyring")
    line = session.manager("public", made)
    check(
        line.startswith("ssh-ed25519 ") and line.endswith(" Laptop"),
        "Settings makes Ed25519 keys and shows their public half",
    )
    check(
        "Laptop" in session.manager("keys").split(",") and len(session.confirmations()) == asked,
        "making and listing keys doesn't ask you to confirm it's you",
    )
    generated = os.path.join(folder, "generated.pub")
    with open(generated, "w") as output:
        output.write(line + "\n")
    script(access="allow", remember=True)
    check(signs(environment, folder, generated, "generated"), "a key made by Settings signs")
    check(
        signs_in(environment, folder, generated, ED25519),
        "an Ed25519 key made by Settings signs in over post-quantum key exchange",
    )
    check(
        not requests("access")[-1]["request"].get("remember"),
        "a program of yours is never offered to be remembered for a careful key",
    )
    hybrid_line = session.manager("public", session.manager("generate", "Desk", "mldsa44-ed25519"))
    check(
        hybrid_line.startswith("ssh-mldsa44-ed25519 ") and hybrid_line.endswith(" Desk"),
        "Settings makes ML-DSA-44 + Ed25519 keys when asked",
    )
    hybrid = os.path.join(folder, "hybrid.pub")
    with open(hybrid, "w") as output:
        output.write(hybrid_line + "\n")
    check(
        signs_in(environment, folder, hybrid, HYBRID),
        "an ML-DSA-44 + Ed25519 key made by Settings signs in to a server that only takes those",
    )

    subprocess.run(["ssh-add", "-q", "-d", generated], env=environment, check=True, capture_output=True)
    check(
        "Laptop" not in public_keys()
        and "Laptop" in session.manager("keys").split(",")
        and session.manager("unloaded") == made,
        "ssh-add -d puts a stored key away without deleting it",
    )
    check(
        session.manager("load", made) == "ok" and "Laptop" in public_keys() and session.manager("unloaded") == "",
        "Settings loads a key that was put away",
    )
    subprocess.run(["ssh-add", "-q", "-D"], env=environment, check=True, capture_output=True)
    check(
        "no identities" in public_keys() and "Laptop" in session.manager("keys").split(","),
        "ssh-add -D puts every key away and deletes none",
    )
    session.manager("load", made)
    timed = os.path.join(folder, "timed")
    subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "timed key", "-f", timed], check=True)
    subprocess.run(["ssh-add", "-q", "-t", "2", timed], env=environment, check=True, capture_output=True)
    check(
        "timed key" in public_keys()
        and "timed key" not in session.manager("keys").split(",")
        and signs(environment, folder, timed + ".pub", "timed"),
        "a key added with a time limit signs without being stored",
    )
    time.sleep(3)
    check("timed key" not in public_keys(), "a key added with a time limit goes away when the time is up")
