import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import type { Keybindings } from '../../context.js';
import { portalObject } from '../core/exported.js';
import { CANCELLED, ENDED, SUCCESS, respond, type Invocation, type Options } from '../core/request.js';
import { PortalSession, findSession } from '../core/session.js';
import { alternatives, canonical, claimable, reservedAccelerators } from './accelerators.js';
import { allowShortcuts } from './consentDialog.js';
import { recordShortcuts } from './recordDialog.js';
import { ShortcutStore, type AppShortcuts } from './store.js';

const GLOBAL_SHORTCUTS_XML = `<node><interface name="org.freedesktop.impl.portal.GlobalShortcuts">
  <method name="CreateSession">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="BindShortcuts">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="a(sa{sv})" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="ListShortcuts">
    <arg type="o" direction="in"/><arg type="o" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="ConfigureShortcuts"><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/></method>
  <signal name="Activated"><arg type="o"/><arg type="s"/><arg type="t"/><arg type="a{sv}"/></signal>
  <signal name="Deactivated"><arg type="o"/><arg type="s"/><arg type="t"/><arg type="a{sv}"/></signal>
  <signal name="ShortcutsChanged"><arg type="o"/><arg type="a(sa{sv})"/></signal>
  <property name="version" type="u" access="read"/>
</interface></node>`;

const TRIGGER_MODIFIERS: Record<string, string> = { CTRL: '<Control>', SHIFT: '<Shift>', ALT: '<Alt>', LOGO: '<Super>', NUM: '<Mod2>' };

type Requested = [id: string, options: Options][];

function fromTrigger(trigger: string): string {
  const parts = trigger.split('+');
  const key = parts.pop()!;
  return parts.map(part => TRIGGER_MODIFIERS[part.toUpperCase()] ?? `<${part}>`).join('') + key;
}

function preferred(options: Options): string[] {
  return [options.preferred_trigger?.recursiveUnpack() as string | string[] | undefined].flat()
    .filter((trigger): trigger is string => !!trigger).map(fromTrigger);
}

class ShortcutSession extends PortalSession {
  ids: string[] = [];
  readonly grabs = new Map<number, string>();
  readonly held = new Set<string>();

  constructor(handle: string, appId: string, owner: string, private readonly onClosed: (session: ShortcutSession) => void) {
    super(handle, appId, owner);
  }

  release(): void {
    for (const action of this.grabs.keys()) global.display.ungrab_accelerator(action);
    this.grabs.clear();
    this.held.clear();
  }

  protected closed(): void {
    this.release();
    this.onClosed(this);
  }
}

export class GlobalShortcutsPortal {
  readonly dbus = portalObject(GLOBAL_SHORTCUTS_XML, this);
  readonly version = 2;
  private readonly store = new ShortcutStore();
  private readonly sessions = new Set<ShortcutSession>();
  private readonly signals: number[];

  constructor(private readonly keybindings: Keybindings) {
    this.signals = [
      global.display.connect('accelerator-activated', (_display, action: number, _device, timestamp: number) => this.trigger('Activated', action, timestamp)),
      global.display.connect('accelerator-deactivated', (_display, action: number, _device, timestamp: number) => this.trigger('Deactivated', action, timestamp)),
    ];
  }

  CreateSessionAsync([, sessionHandle, appId]: [string, string, string, Options], invocation: Invocation): void {
    this.sessions.add(new ShortcutSession(sessionHandle, appId, invocation.get_sender()!, session => this.forget(session)));
    respond(invocation, [SUCCESS, {}]);
  }

  async BindShortcutsAsync([handle, sessionHandle, requested]: [string, string, Requested, string, Options], invocation: Invocation): Promise<void> {
    const session = findSession(sessionHandle, ShortcutSession, invocation);
    if (!session) {
      respond(invocation, [ENDED, {}]);
      return;
    }
    const stored = this.store.app(session.appId);
    const proposed = this.bind(session.appId, requested);
    const added = requested.map(([id]) => id).filter(id => !stored[id]?.shortcuts.length && proposed[id].shortcuts.length).map(id => proposed[id]);
    if (added.length && !await allowShortcuts(handle, session.appId, added)) {
      respond(invocation, [CANCELLED, {}]);
      return;
    }
    if (!session.active) {
      respond(invocation, [ENDED, {}]);
      return;
    }
    const shortcuts = this.bind(session.appId, requested);
    this.store.save(session.appId, shortcuts);
    session.ids = requested.map(([id]) => id);
    this.grab(session, shortcuts);
    respond(invocation, [SUCCESS, { shortcuts: this.describe(session, shortcuts) }]);
  }

  ListShortcutsAsync([, sessionHandle]: [string, string], invocation: Invocation): void {
    const session = findSession(sessionHandle, ShortcutSession, invocation);
    if (session) respond(invocation, [SUCCESS, { shortcuts: this.describe(session, this.store.app(session.appId)) }]);
    else respond(invocation, [ENDED, {}]);
  }

  ConfigureShortcutsAsync([sessionHandle]: [string, string, Options], invocation: Invocation): void {
    const session = findSession(sessionHandle, ShortcutSession, invocation);
    if (!session) {
      invocation.return_dbus_error('org.freedesktop.DBus.Error.InvalidArgs', `${sessionHandle} is not a shortcuts session`);
      return;
    }
    invocation.return_value(null);
    const unavailable = new Set([...reservedAccelerators(), ...this.heldByOthers(session.appId)]);
    const stored = this.store.app(session.appId);
    const wanted = new Set([...this.sessions].filter(other => other.appId === session.appId).flatMap(other => other.ids));
    void recordShortcuts(session.appId, Object.fromEntries(Object.entries(stored).filter(([id]) => wanted.has(id))), unavailable).then(edited => {
      if (!edited) return;
      this.store.save(session.appId, { ...this.store.app(session.appId), ...edited });
      for (const other of this.sessions) {
        if (other.appId !== session.appId) continue;
        this.grab(other, edited);
        this.dbus.emit_signal('ShortcutsChanged', new GLib.Variant('(oa(sa{sv}))', [other.handle, this.describe(other, edited).deepUnpack() as [string, Options][]]));
      }
    });
  }

  destroy(): void {
    for (const session of this.sessions) session.close();
    for (const id of this.signals) global.display.disconnect(id);
  }

  private forget(session: ShortcutSession): void {
    this.sessions.delete(session);
    for (const other of this.sessions) this.grab(other, this.store.app(other.appId));
  }

  private heldByOthers(appId: string): string[] {
    return [...this.sessions].filter(other => other.appId !== appId).flatMap(other => [...other.held]);
  }

  private bind(appId: string, requested: Requested): AppShortcuts {
    const stored = this.store.app(appId);
    const unavailable = new Set([...reservedAccelerators(), ...this.heldByOthers(appId),
      ...Object.values(stored).flatMap(shortcut => shortcut.shortcuts.map(canonical))]);
    const bound: AppShortcuts = { ...stored };
    for (const [id, options] of requested) {
      const description = (options.description?.deepUnpack() as string | undefined) ?? stored[id]?.description ?? id;
      if (stored[id]?.shortcuts.length || stored[id]?.chosen) {
        bound[id] = { ...stored[id], description };
        continue;
      }
      const accepted = preferred(options).filter(accelerator => claimable(accelerator) && !unavailable.has(canonical(accelerator)));
      accepted.forEach(accelerator => unavailable.add(canonical(accelerator)));
      bound[id] = { description, shortcuts: accepted };
    }
    return bound;
  }

  private grab(session: ShortcutSession, shortcuts: AppShortcuts): void {
    session.release();
    for (const id of session.ids) {
      for (const accelerator of shortcuts[id]?.shortcuts ?? []) {
        const action = global.display.grab_accelerator(accelerator, Meta.KeyBindingFlags.TRIGGER_RELEASE | Meta.KeyBindingFlags.IGNORE_AUTOREPEAT | Meta.KeyBindingFlags.NON_MASKABLE);
        if (action === Meta.KeyBindingAction.NONE) continue;
        this.keybindings.allow(Meta.external_binding_name_for_action(action), Shell.ActionMode.NORMAL);
        session.grabs.set(action, id);
        session.held.add(canonical(accelerator));
      }
    }
  }

  private describe(session: ShortcutSession, shortcuts: AppShortcuts): GLib.Variant {
    return new GLib.Variant('a(sa{sv})', session.ids.filter(id => shortcuts[id]).map((id): [string, Options] => {
      const { description, shortcuts: accelerators } = shortcuts[id];
      const options: Options = { description: new GLib.Variant('s', description) };
      if (accelerators.length) options.trigger_description = new GLib.Variant('s', alternatives(accelerators));
      return [id, options];
    }));
  }

  private trigger(signal: 'Activated' | 'Deactivated', action: number, timestamp: number): void {
    for (const session of this.sessions) {
      const id = session.grabs.get(action);
      if (id) this.dbus.emit_signal(signal, new GLib.Variant('(osta{sv})', [session.handle, id, timestamp, {}]));
    }
  }
}
