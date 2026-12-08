#!/usr/bin/env python3
import json
import struct
import sys

from client import DISPLAY, Connection, Toplevel, read_string, string

OBJECTS = ("compositor", "shm", "wm_base", "alert_manager", "decoration_manager", "surface", "xdg_surface", "toplevel", "decoration", "pool", "buffer", "sync")
DECORATION_OBJECTS = ("decoration_manager", "decoration")
GET_ALERT = 1
DESTROY, SET_TITLE, SET_MESSAGE, ADD_BUTTON, SET_FIELD, SET_DETAILS, SET_TITLEBAR_HEIGHT, SHOW = range(8)
CHOSEN, CANCELLED = 0, 1
ROLES = {"normal": 0, "default": 1, "cancel": 2, "destructive": 3}
TOPLEVEL_CLOSE = 1
GET_TOPLEVEL_DECORATION, SET_MODE, SERVER_SIDE = 1, 1, 2
SYNC_REQUEST, SYNC_DONE = 0, 0


def describe(connection, alert, spec):
    if "title" in spec:
        connection.send(alert, SET_TITLE, string(spec["title"]))
    if "message" in spec:
        connection.send(alert, SET_MESSAGE, string(spec["message"]))
    for label, role in spec.get("buttons", []):
        connection.send(alert, ADD_BUTTON, string(label) + struct.pack("=I", ROLES.get(role, 9)))
    if "field" in spec:
        text, placeholder = spec["field"]
        connection.send(alert, SET_FIELD, string(text) + string(placeholder))
    if "details" in spec:
        connection.send(alert, SET_DETAILS, string(spec["details"]))
    if "titlebar" in spec:
        connection.send(alert, SET_TITLEBAR_HEIGHT, struct.pack("=I", spec["titlebar"]))
    connection.send(alert, SHOW)
    if spec.get("late"):
        connection.send(alert, SET_TITLE, string("Too late"))


def main():
    title, specs, color, decorated = sys.argv[1], json.loads(sys.argv[2]), bytes.fromhex(sys.argv[3]), sys.argv[4] == "server"
    windowed = any(spec.get("parent") for spec in specs)
    names = [name for name in OBJECTS if decorated or name not in DECORATION_OBJECTS] if windowed else OBJECTS[:4]
    ids = {name: index + 4 for index, name in enumerate(names)}
    first = 4 + len(names)
    alerts = {first + number: spec for number, spec in enumerate(specs)}
    connection = Connection()
    connection.bind([
        ("wl_compositor", 4, ids["compositor"]),
        ("wl_shm", 1, ids["shm"]),
        ("xdg_wm_base", 1, ids["wm_base"]),
        ("kestrel_alert_manager_v1", 1, ids["alert_manager"]),
        *([("zxdg_decoration_manager_v1", 1, ids["decoration_manager"])] if decorated else []),
    ])

    def decorate():
        if decorated:
            connection.send(ids["decoration_manager"], GET_TOPLEVEL_DECORATION, struct.pack("=II", ids["decoration"], ids["toplevel"]))
            connection.send(ids["decoration"], SET_MODE, struct.pack("=I", SERVER_SIDE))

    if windowed:
        toplevel = Toplevel(connection, ids, 640, 420, color[::-1] + b"\xff")
        toplevel.map(title, "com.lantharos.Kestrel.Alerts", decorate)

    def show_alerts():
        for alert, spec in alerts.items():
            parent = ids["toplevel"] if spec.get("parent") else 0
            connection.send(ids["alert_manager"], GET_ALERT, struct.pack("=II", alert, parent))
            describe(connection, alert, spec)

    configured = False
    if not windowed:
        show_alerts()
    for sender, opcode, payload in connection.events():
        if sender == DISPLAY and opcode == 0:
            print(f"error {struct.unpack_from('=II', payload)[1]}", flush=True)
            return
        if sender in alerts and opcode == CHOSEN:
            (index,) = struct.unpack_from("=I", payload)
            field, _ = read_string(payload, 4)
            print(f"chosen {sender - first} {index} {field}", flush=True)
        elif sender in alerts and opcode == CANCELLED:
            print(f"cancelled {sender - first}", flush=True)
        elif sender == ids.get("toplevel") and opcode == TOPLEVEL_CLOSE:
            connection.send(ids["toplevel"], DESTROY)
            connection.send(ids["xdg_surface"], DESTROY)
            print("closed", flush=True)
        elif sender == ids.get("sync") and opcode == SYNC_DONE:
            show_alerts()
        elif windowed:
            toplevel.handle(sender, opcode, payload)
            if sender == ids["xdg_surface"] and not configured:
                configured = True
                connection.send(DISPLAY, SYNC_REQUEST, struct.pack("=I", ids["sync"]))


main()
