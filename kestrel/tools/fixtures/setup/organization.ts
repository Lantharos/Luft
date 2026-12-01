import GLib from 'gi://GLib';

import type {Publish} from '../system/bus.js';
import type {Model} from '../system/devices/udisks/model.js';
import {organizationStick} from '../system/devices/udisks/drives.js';

const ORGANIZATION = `<node><interface name="com.lantharos.Organization1">
  <method name="Join"><arg name="enrollment" type="s" direction="in"/></method>
  <method name="Leave"><arg name="release" type="s" direction="in"/></method>
  <property name="Name" type="s" access="read"/>
  <property name="Address" type="s" access="read"/>
  <property name="Key" type="s" access="read"/>
  <property name="Serial" type="t" access="read"/>
  <property name="Computer" type="s" access="read"/>
</interface></node>`;
const CONTROL = `<node><interface name="com.lantharos.KestrelChecks.Organization">
  <method name="SetName"><arg type="s" direction="in"/></method>
  <method name="PlugInStick"><arg name="changed" type="b" direction="in"/></method>
  <method name="UnplugStick"/>
</interface></node>`;

export const ORGANIZATION_NAME = 'com.lantharos.Organization1';
export const ENROLLMENT_FOLDER = GLib.build_filenamev([KESTREL_TOOLS.root, 'kestrel/tools/fixtures/setup/organization']);
const CHANGED_FOLDER = GLib.build_filenamev([KESTREL_TOOLS.root, 'kestrel/tools/fixtures/setup/organization-changed']);

/** The organization service, and a USB stick with its enrollment file, as signed or changed after signing, that checks plug in and out. */
export function publishOrganization(publish: Publish, calls: string[], udisks: Model) {
  const state = {Name: ''};
  const sticks = [organizationStick(ENROLLMENT_FOLDER, '5A1E-0C3D'), organizationStick(CHANGED_FOLDER, '5A1E-0C3E')];
  let stick = sticks[0];
  publish(ORGANIZATION, {
    get Name() { return state.Name; },
    get Address() { return state.Name ? 'https://acme.example/.well-known/luft/k7q4m2' : ''; },
    get Key() { return state.Name ? 'a04c-e787-4aea-9694' : ''; },
    get Serial() { return 0; },
    get Computer() { return '3f9a-c210-77de-0b41'; },
    Join: () => void calls.push('Organization1.Join'),
    Leave: () => void calls.push('Organization1.Leave'),
  }, '/com/lantharos/Organization1');
  publish(CONTROL, {
    SetName: (name: string) => void (state.Name = name),
    PlugInStick: (changed: boolean) => {
      stick = sticks[changed ? 1 : 0];
      udisks.plugIn(stick);
    },
    UnplugStick: () => {
      for (const block of [...udisks.blocks.values()].filter(block => block.drive === stick.drive.path && block.mountPoints?.length)) udisks.unmount(block.path);
      udisks.powerOff(stick.drive.path);
    },
  }, '/com/lantharos/KestrelChecks/Organization');
}
