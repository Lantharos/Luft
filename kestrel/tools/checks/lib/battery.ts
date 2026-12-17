import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {call} from './dbus.js';

const TYPES = {IsPresent: 'b', OnBattery: 'b', State: 'u', Percentage: 'd', TimeToEmpty: 'x', TimeToFull: 'x', EnergyRate: 'd',
  ChargeThresholdSupported: 'b', ChargeThresholdEnabled: 'b', ChargeStartThreshold: 'u', ChargeEndThreshold: 'u'};

const typeOf: Record<string, string> = TYPES;

export type BatteryValues = Partial<Record<keyof typeof TYPES, number | boolean>>;

export const UPOWER_STATE = {charging: 1, discharging: 2, full: 4, pendingCharge: 5};

function control(method: string, parameters: GLib.Variant | null = null) {
  return call('org.freedesktop.UPower', '/com/lantharos/KestrelChecks/Battery', 'com.lantharos.KestrelChecks.Battery', method, parameters, null, {connection: Gio.DBus.system});
}

export function setBattery(values: BatteryValues) {
  const entries = Object.entries(values).map(([name, value]) => [name, new GLib.Variant(typeOf[name], value)]);
  return control('Set', new GLib.Variant('(a{sv})', [Object.fromEntries(entries)]));
}

export const resetBattery = () => control('Reset');

export function setPowerProfile(profile: string) {
  return call('org.freedesktop.UPower.PowerProfiles', '/org/freedesktop/UPower/PowerProfiles', 'org.freedesktop.DBus.Properties', 'Set',
    new GLib.Variant('(ssv)', ['org.freedesktop.UPower.PowerProfiles', 'ActiveProfile', new GLib.Variant('s', profile)]), null, {connection: Gio.DBus.system});
}
