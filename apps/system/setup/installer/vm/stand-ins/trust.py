#!/usr/bin/env python3
import sys
from pathlib import Path

from gi.repository import Gio, GLib

STATE, CODE, ASKED = sys.argv[1:]
PATH = "/com/lantharos/Trust1"
NODE = """<node>
  <interface name="com.lantharos.Trust1">
    <property name="SecureBoot" type="s" access="read"/>
    <property name="SigningKey" type="a{sv}" access="read"/>
    <method name="EnrollSigningKey"><arg type="s" direction="out"/></method>
  </interface>
</node>"""
PROPERTIES = {
    "SecureBoot": GLib.Variant("s", "on"),
    "SigningKey": GLib.Variant("a{sv}", {"State": GLib.Variant("s", STATE), "Available": GLib.Variant("b", True)}),
}


def call(connection, sender, path, interface, method, parameters, invocation):
    Path(ASKED).write_text(CODE)
    invocation.return_value(GLib.Variant("(s)", (CODE,)))


def get_property(connection, sender, path, interface, name):
    return PROPERTIES[name]


def acquired(connection, _name):
    connection.register_object(PATH, Gio.DBusNodeInfo.new_for_xml(NODE).interfaces[0], call, get_property)


Gio.bus_own_name(Gio.BusType.SYSTEM, "com.lantharos.Trust1", Gio.BusNameOwnerFlags.NONE, acquired, None, None)
GLib.MainLoop().run()
