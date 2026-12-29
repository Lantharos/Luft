#!/usr/bin/env python3
import sys
from pathlib import Path

from gi.repository import Gio, GLib

RECORD = Path(sys.argv[1])
MANAGER = "/net/reactivated/Fprint/Manager"
DEVICE = "/net/reactivated/Fprint/Device/0"
NODE = """<node>
  <interface name="net.reactivated.Fprint.Manager">
    <method name="GetDefaultDevice"><arg type="o" direction="out"/></method>
  </interface>
  <interface name="net.reactivated.Fprint.Device">
    <method name="Claim"><arg type="s" direction="in"/></method>
    <method name="Release"/>
    <method name="EnrollStart"><arg type="s" direction="in"/></method>
    <method name="EnrollStop"/>
    <signal name="EnrollStatus"><arg type="s"/><arg type="b"/></signal>
  </interface>
</node>"""
SCANS = [("enroll-stage-passed", False), ("enroll-completed", True)]
calls = []


def scan(connection, scans) -> bool:
    result, done = next(scans)
    connection.emit_signal(None, DEVICE, "net.reactivated.Fprint.Device", "EnrollStatus", GLib.Variant("(sb)", (result, done)))
    return not done


def call(connection, sender, path, interface, method, parameters, invocation):
    if method == "GetDefaultDevice":
        invocation.return_value(GLib.Variant("(o)", (DEVICE,)))
        return
    calls.append(" ".join([method, *parameters.unpack()]))
    RECORD.write_text(" ".join(calls))
    invocation.return_value(None)
    if method == "EnrollStart":
        GLib.timeout_add(300, scan, connection, iter(SCANS))


def acquired(connection, _name):
    node = Gio.DBusNodeInfo.new_for_xml(NODE)
    connection.register_object(MANAGER, node.interfaces[0], call)
    connection.register_object(DEVICE, node.interfaces[1], call)


Gio.bus_own_name(Gio.BusType.SYSTEM, "net.reactivated.Fprint", Gio.BusNameOwnerFlags.NONE, acquired, None, None)
GLib.MainLoop().run()
