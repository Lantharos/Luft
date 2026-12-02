import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as GnomeSession from '../../../session/actions/gnomeSession.js';
import * as KestrelUi from '../../../kestrelUi.js';
import * as Layout from '../../../core/stage/layout.js';
import * as Main from '../../../core/main.js';
import { pressable } from '../../../shared/motion/motion.js';
import { NotificationMessage } from '../messages/notificationMessage.js';

import { BannerStack } from './banners/bannerStack.js';
import { bannerAllowed, heldBack, soundAllowed } from './bannerRules.js';
import { FocusGrabber } from './banners/focusGrabber.js';
import { StackPointer } from './banners/stackPointer.js';
import { Notification, Source } from './notification.js';
import { NotificationDestroyedReason, State, Urgency } from './notificationEnums.js';
import type { NotificationPolicy } from './notificationPolicy.js';
import { direction } from '../../../shared/layout/edge.js';

export { Action, Notification, Sound, Source } from './notification.js';
export { NotificationDestroyedReason, PrivacyScope, State, Urgency } from './notificationEnums.js';
export { NotificationApplicationPolicy, NotificationGenericPolicy, NotificationPolicy } from './notificationPolicy.js';
export { getSystemSource } from './systemSource.js';

const SHELL_KEYBINDINGS_SCHEMA = 'com.lantharos.kestrel.keybindings';

const NOTIFICATION_TIMEOUT = 4000;
const NOTICED_TIMEOUT = 2000;
const NUDGED_TIMEOUT = 1000;

const MAX_BANNERS = 4;
const MAX_WAITING = 3;

const IDLE_TIME = 1000;

interface PresenceRemote {
  readonly status: number;
  connectSignal(name: 'StatusChanged', callback: (proxy: Gio.DBusProxy, sender: string, args: [number]) => void): number;
}

type NotificationBanner = InstanceType<typeof NotificationMessage>;

interface ShownBanner {
  readonly notification: Notification;
  readonly banner: NotificationBanner;
  state: State;
  timeoutId: number;
  removed: boolean;
  expired: boolean;
  held: boolean;
  looked: boolean;
  noticed: boolean;
  lastSeen: [number, number];
}

export namespace MessageTray {
  export interface Signals extends St.Widget.SignalSignatures {
    'queue-changed': () => void;
    'source-added': (source: Source) => void;
    'source-removed': (source: Source) => void;
  }
}

export class MessageTray extends St.Widget {
  static [GObject.signals] = {
    'queue-changed': {},
    'source-added': { param_types: [Source.$gtype] },
    'source-removed': { param_types: [Source.$gtype] },
  };

  static {
    GObject.registerClass(this);

    this.get_binding_pool().install_closure('close', Clutter.KEY_Escape, Clutter.ModifierType.RELEASE_MASK, ((tray: MessageTray) => {
      tray.expireNotification();
      return Clutter.EVENT_STOP;
    }) as unknown as GObject.Closure);
  }

  declare connect: GObject.SignalMethods<this, MessageTray.Signals>['connect'];
  declare emit: GObject.SignalMethods<this, MessageTray.Signals>['emit'];

  private readonly presence: Gio.DBusProxy & PresenceRemote;
  private busy = false;
  private bannerBlockedValue = false;
  private readonly notificationSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.notifications' });
  private readonly stack = new BannerStack();
  private readonly focusGrabber: FocusGrabber;
  private notificationQueue: Notification[] = [];
  private shown: ShownBanner[] = [];
  private full = false;
  private activeWatch = 0;
  private readonly idleMonitor = global.backend.get_core_idle_monitor();
  private readonly pointer: StackPointer;
  private pointerInNotification = false;
  private updatingState = false;
  private readonly sources = new Set<Source>();

  constructor() {
    super({
      visible: false,
      clip_to_allocation: true,
      layout_manager: new Clutter.BinLayout(),
    });

    this.presence = GnomeSession.Presence((proxy: PresenceRemote) => this.onStatusChanged(proxy.status)) as Gio.DBusProxy & PresenceRemote;
    this.presence.connectSignal('StatusChanged', (_proxy, _sender, [status]) => this.onStatusChanged(status));

    this.add_constraint(new Layout.MonitorConstraint({ primary: true, work_area: true }));

    this.pointer = new StackPointer(this.stack.actor, () => this.onPointerEntered(), () => this.onPointerLeft());
    this.add_child(this.stack.actor);

    this.focusGrabber = new FocusGrabber(this.stack.actor);

    Main.layoutManager.addChrome(this);
    Main.layoutManager.trackChrome(this.stack.actor);

    global.display.connectObject('in-fullscreen-changed', () => this.updateState(), this);

    Main.sessionMode.connect('updated', () => this.updateState());

    Main.xdndHandler.connect('drag-begin', () => Shell.util_set_hidden_from_pick(this, true));
    Main.xdndHandler.connect('drag-end', () => Shell.util_set_hidden_from_pick(this, false));

    Main.wm.addKeybinding('focus-active-notification',
      new Gio.Settings({ schema_id: SHELL_KEYBINDINGS_SCHEMA }),
      Meta.KeyBindingFlags.NONE,
      Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
      () => this.expandNewestNotification());

    this.updateState();
  }

  expireNotification(): void {
    const focus = global.stage.get_key_focus();
    const focused = focus && this.shown.find(shown => shown.banner.contains(focus));
    for (const shown of focused ? [focused] : this.shown) shown.expired = true;
    this.updateState();
  }

  get queueCount(): number {
    return this.notificationQueue.length;
  }

  get queuedNotifications(): readonly Notification[] {
    return this.notificationQueue;
  }

  get shownNotifications(): Notification[] {
    return this.shown.map(shown => shown.notification);
  }

  bannerFor(notification: Notification): NotificationBanner | null {
    return this.shownFor(notification)?.banner ?? null;
  }

  stateOf(notification: Notification): State {
    return this.shownFor(notification)?.state ?? State.HIDDEN;
  }

  set bannerBlocked(blocked: boolean) {
    if (this.bannerBlockedValue === blocked) return;
    this.bannerBlockedValue = blocked;
    this.updateState();
  }

  hasSource(source: Source): boolean {
    return this.sources.has(source);
  }

  add(source: Source): void {
    if (this.hasSource(source)) {
      log(`Trying to re-add source ${source.title}`);
      return;
    }

    source.policy.store();
    source.policy.connect('notify::enable', () => this.onSourceEnableChanged(source.policy, source));
    source.policy.connect('notify', () => this.updateState());
    this.onSourceEnableChanged(source.policy, source);
  }

  private addSource(source: Source): void {
    this.sources.add(source);
    source.connectObject(
      'notification-request-banner', (_source: Source, notification: Notification) => this.onNotificationRequestBanner(notification),
      'notification-removed', (_source: Source, notification: Notification) => this.onNotificationRemoved(notification),
      'destroy', () => this.removeSource(source), this);
    this.emit('source-added', source);
  }

  private removeSource(source: Source): void {
    this.sources.delete(source);
    source.disconnectObject(this);
    this.emit('source-removed', source);
  }

  getSources(): Source[] {
    return [...this.sources.keys()];
  }

  private onSourceEnableChanged(policy: NotificationPolicy, source: Source): void {
    if (this.hasSource(source) === policy.enable) return;
    if (policy.enable)
      this.addSource(source);
    else
      this.removeSource(source);
  }

  private shownFor(notification: Notification): ShownBanner | undefined {
    return this.shown.find(shown => shown.notification === notification);
  }

  private showing(): ShownBanner[] {
    return this.shown.filter(shown => shown.state !== State.HIDING);
  }

  private onNotificationRemoved(notification: Notification): void {
    const shown = this.shownFor(notification);
    if (shown) {
      shown.removed = true;
      if (shown.state !== State.HIDING) {
        this.updateTimeout(shown, 0);
        this.updateState();
      }
      return;
    }
    const index = this.notificationQueue.indexOf(notification);
    if (index === -1) return;
    this.notificationQueue.splice(index, 1);
    this.emit('queue-changed');
  }

  private onNotificationRequestBanner(notification: Notification): void {
    if (notification.acknowledged) return;

    if (soundAllowed(notification, this.notificationSettings))
      notification.playSound();

    if (!bannerAllowed(notification, this.notificationSettings)) {
      const holds = heldBack(notification);
      for (const hold of holds) hold.take(notification);
      if (!holds.length && !notification.source.policy.keepInList)
        this.discardSoon(notification);
      return;
    }

    const shown = this.shownFor(notification);
    if (shown) {
      this.updateShowingNotification(shown);
    } else if (!this.notificationQueue.includes(notification)) {
      const full = this.queueCount + this.showing().length >= MAX_BANNERS + MAX_WAITING;
      if (!full || notification.urgency === Urgency.CRITICAL) {
        this.notificationQueue.push(notification);
        this.notificationQueue.sort((n1, n2) => n2.urgency - n1.urgency);
        this.emit('queue-changed');
      }
    }
    this.updateState();
  }

  private discardSoon(notification: Notification): void {
    let idleId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
      idleId = 0;
      notification.destroy(NotificationDestroyedReason.EXPIRED);
      return GLib.SOURCE_REMOVE;
    });
    notification.connect('destroy', () => {
      if (idleId)
        GLib.source_remove(idleId);
    });
  }

  private onStatusChanged(status: number): void {
    if (status === GnomeSession.PresenceStatus.BUSY) {
      for (const shown of this.shown) this.updateTimeout(shown, 0);
      this.busy = true;
    } else if (status !== GnomeSession.PresenceStatus.IDLE) {
      this.busy = false;
    }
    this.updateState();
  }

  private onPointerEntered(): void {
    this.pointerInNotification = true;
    this.updateState();
  }

  private onPointerLeft(): void {
    this.pointerInNotification = false;
    for (const shown of this.shown) {
      if (shown.looked) this.updateTimeout(shown, 0);
      else if (shown.state === State.SHOWN && !shown.held) this.startTimeout(shown);
    }
    this.updateState();
  }

  private updateState(): void {
    const hasMonitor = Main.layoutManager.primaryMonitor != null;
    this.visible = !this.bannerBlockedValue && hasMonitor && this.shown.length > 0;
    if (this.bannerBlockedValue || !hasMonitor) return;
    if (this.updatingState) return;

    this.updatingState = true;

    let changed = false;
    this.notificationQueue = this.notificationQueue.filter(notification => {
      changed ||= notification.acknowledged;
      return !notification.acknowledged;
    });
    if (changed)
      this.emit('queue-changed');

    const hasNotifications: boolean = Main.sessionMode.hasNotifications;

    for (const shown of this.showing()) {
      if (shown.removed || !hasNotifications || shown.expired || this.expires(shown))
        this.hideNotification(shown, hasNotifications);
      shown.expired = false;
    }
    this.followPointer();
    if (hasNotifications)
      this.showQueued();

    this.updatingState = false;
  }

  private expires(shown: ShownBanner): boolean {
    return !shown.held &&
      shown.noticed &&
      shown.state === State.SHOWN &&
      shown.timeoutId === 0 &&
      shown.notification.urgency !== Urgency.CRITICAL &&
      !this.pointerInNotification;
  }

  private followPointer(): void {
    if (!this.pointerInNotification) return;
    const hovered = this.shown.find(shown => shown.state === State.SHOWN && shown.banner.hover);
    if (!hovered) return;
    hovered.looked = true;
    this.expandBanner(hovered, false);
  }

  private showQueued(): void {
    while (this.notificationQueue.length && !this.full && this.showing().length < MAX_BANNERS) {
      const next = this.notificationQueue[0];
      const limited = this.busy || Main.layoutManager.primaryMonitor!.inFullscreen;
      if (limited && !next.forFeedback && next.urgency !== Urgency.CRITICAL) return;
      this.full = !this.showNotification(next);
    }
  }

  private onIdleMonitorBecameActive(): void {
    this.activeWatch = 0;
    for (const shown of this.showing().filter(shown => !shown.noticed)) {
      shown.noticed = true;
      this.updateTimeout(shown, NOTICED_TIMEOUT);
    }
    this.updateState();
  }

  private noticed(): boolean {
    if (this.idleMonitor.get_idletime() <= IDLE_TIME) return true;
    this.activeWatch ||= this.idleMonitor.add_user_active_watch(() => this.onIdleMonitorBecameActive());
    return false;
  }

  private showNotification(notification: Notification): boolean {
    const banner = new NotificationMessage(notification);
    banner.can_focus = false;
    banner.header.expandButton.visible = false;
    banner.add_style_class_name('notification-banner');

    if (!this.shown.length) {
      this.stack.anchor();
      this.show();
      global.compositor.disable_unredirect();
      this.pointer.reset();
    }

    const [x, y] = global.get_pointer();
    const shown: ShownBanner = {
      notification,
      banner,
      state: State.SHOWING,
      timeoutId: 0,
      removed: false,
      expired: false,
      held: false,
      looked: false,
      noticed: this.noticed(),
      lastSeen: [x, y],
    };
    this.shown.push(shown);
    const room = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex).height;
    if (!this.stack.add(banner, room, () => this.arrived(shown))) {
      this.shown.pop();
      return false;
    }

    this.notificationQueue.shift();
    this.emit('queue-changed');

    new KestrelUi.SwipeAway(banner, {
      downward: this.stack.edge === 'bottom',
      held: held => this.holdBanner(shown, held),
      dismissed: () => notification.destroy(NotificationDestroyedReason.DISMISSED),
    });
    pressable(banner);
    banner.connect('notify::hover', () => this.updateState());

    this.acknowledge(shown);
    this.pointer.shownAt(x, y);
    return true;
  }

  private acknowledge(shown: ShownBanner): void {
    const { notification } = shown;
    notification.acknowledged = true;
    if (notification.urgency === Urgency.CRITICAL || notification.source.policy.forceExpanded)
      this.expandBanner(shown, true);
  }

  private updateShowingNotification(shown: ShownBanner): void {
    this.acknowledge(shown);
    if (shown.state === State.HIDING) {
      shown.state = State.SHOWING;
      this.stack.restore(shown.banner, () => this.arrived(shown));
    } else if (shown.state === State.SHOWN) {
      this.startTimeout(shown);
    }
  }

  private arrived(shown: ShownBanner): void {
    if (shown.state !== State.SHOWING) return;
    shown.state = State.SHOWN;
    this.startTimeout(shown);
    this.updateState();
  }

  private holdBanner(shown: ShownBanner, held: boolean): void {
    shown.held = held;
    if (held)
      this.updateTimeout(shown, 0);
    else if (shown.state === State.SHOWN)
      this.startTimeout(shown);
  }

  private startTimeout(shown: ShownBanner): void {
    if (shown.notification.urgency !== Urgency.CRITICAL)
      this.updateTimeout(shown, NOTIFICATION_TIMEOUT);
  }

  private updateTimeout(shown: ShownBanner, timeout: number): void {
    if (shown.timeoutId) {
      GLib.source_remove(shown.timeoutId);
      shown.timeoutId = 0;
    }
    if (timeout <= 0) return;
    shown.timeoutId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, timeout, () => this.notificationTimeout(shown));
  }

  private notificationTimeout(shown: ShownBanner): void {
    shown.timeoutId = 0;
    const [x, y] = global.get_pointer();
    const [lastX, lastY] = shown.lastSeen;
    const [awayX, awayY] = direction(this.stack.edge);
    shown.lastSeen = [x, y];
    if ((x - lastX) * awayX + (y - lastY) * awayY > 10 && !this.pointer.hovered)
      this.updateTimeout(shown, NUDGED_TIMEOUT);
    else if (this.pointer.lingering && (x !== lastX || y !== lastY))
      this.updateTimeout(shown, NUDGED_TIMEOUT);
    else
      this.updateState();
  }

  private hideNotification(shown: ShownBanner, animate: boolean): void {
    const focus = global.stage.get_key_focus();
    if (focus && shown.banner.contains(focus))
      this.focusGrabber.ungrabFocus();
    this.updateTimeout(shown, 0);
    shown.state = State.HIDING;
    this.stack.remove(shown.banner, animate, () => this.hideNotificationCompleted(shown));
  }

  private hideNotificationCompleted(shown: ShownBanner): void {
    this.shown.splice(this.shown.indexOf(shown), 1);
    const { notification } = shown;
    if (!shown.removed && (notification.isTransient || !notification.source.policy.keepInList))
      notification.destroy(NotificationDestroyedReason.EXPIRED);

    this.full = false;
    if (!this.shown.length) {
      this.pointerInNotification = false;
      this.pointer.reset();
      global.compositor.enable_unredirect();
      this.hide();
    }
    this.updateState();
  }

  private expandNewestNotification(): void {
    const newest = this.showing().at(-1);
    if (newest)
      this.expandBanner(newest, false);
  }

  private expandBanner(shown: ShownBanner, autoExpanding: boolean): void {
    shown.banner.expand(!autoExpanding);
    if (!autoExpanding)
      this.focusGrabber.grabFocus(shown.banner);
  }
}
