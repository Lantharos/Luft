import AccountsService from 'gi://AccountsService';
import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as KestrelUi from '../../kestrelUi.js';
import * as Main from '../../core/main.js';
import { Curve, reducedMotion } from '../../shared/motion/motion.js';
import { Authentication } from '../prompt/authentication.js';
import { AuthPrompt } from '../prompt/authPrompt.js';
import { PromptFingerprint } from '../prompt/promptFingerprint.js';
import { connectAuthenticator } from '../prompt/greetd.js';
import { Monument } from '../monument/monument.js';
import { MonumentWake } from '../monument/wake.js';
import { LockBackdrop } from './backdrop.js';
import { settingsLook, slides } from './look/look.js';
import { alignment } from './look/places.js';
import { GlassSheet } from './sheet.js';
import { LockWidgets } from './widgets.js';
import { NotificationsBox } from './notifications.js';
import { rememberedMethod, rememberMethod, type SignInMethod } from './signInMethod.js';
import type { AuthenticatorMode } from '../prompt/greetd.js';
import { allowsPassword, fetchWays, pickMethod, usableWays } from '../prompt/ways.js';
import { getLoginManager } from '../../session/actions/loginManager.js';
import { longPress } from '../../shared/input/longPress.js';

const IDLE_TIMEOUT = 2 * 60;
const LIFT_TIME = 560;
const FROST_SCALE = 1.04;
const UI_SCALE = 1.03;
const UI_SHARE = 0.4;
const UI_DELAY = 0.35;

const MODES: Record<SignInMethod, AuthenticatorMode | null> = {
  'security-key': 'security-key',
  'smart-card': 'smart-card',
  'fingerprint': null,
  'password': 'lock-screen',
};

export namespace UnlockDialog {
  export interface Signals extends St.Widget.SignalSignatures {
    'failed': () => void;
    'unlocked': () => void;
    'wake-up-screen': () => void;
  }
}

export class UnlockDialog extends St.Widget {
  static [GObject.signals] = {
    'failed': {},
    'unlocked': {},
    'wake-up-screen': {},
  };

  static {
    GObject.registerClass(this);
  }

  declare connect: GObject.SignalMethods<this, UnlockDialog.Signals>['connect'];
  declare emit: GObject.SignalMethods<this, UnlockDialog.Signals>['emit'];

  allowCancel = false;
  private editRequested = false;
  private readonly userName = GLib.get_user_name();
  private readonly user = AccountsService.UserManager.get_default().get_user(this.userName);
  private readonly authentication = new Authentication(connectAuthenticator, { mode: 'lock-screen' });
  private readonly fingerprint: PromptFingerprint;
  private ways: SignInMethod[] = ['password'];
  private way: SignInMethod = 'password';
  private running: AuthenticatorMode | null = null;
  private authPrompt: AuthPrompt | null = null;
  private promptActive = false;
  private readonly promptBox = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL });
  private readonly controls = KestrelUi.lockControls();
  private readonly look = settingsLook();
  private readonly backdrop = new LockBackdrop({ loaded: () => this.repaint() });
  private readonly frost = this.backdrop.actor;
  private readonly widgets = new LockWidgets();
  private readonly monument: Monument;
  private readonly wake: MonumentWake;
  private readonly sheet: GlassSheet;
  private readonly unwatchLook: () => void;
  private readonly idleMonitor = global.backend.get_core_idle_monitor();
  private readonly idleWatchId: number;
  private prewarmId = 0;
  private grab: Clutter.Grab | null = null;
  private isModal = false;

  constructor(parentActor: Clutter.Actor) {
    super({
      accessible_role: Atk.Role.WINDOW,
      style_class: 'kestrel-lock',
      visible: false,
      reactive: true,
    });

    parentActor.add_child(this);

    this.frost.set_pivot_point(0.5, 0.5);
    this.add_child(this.frost);

    const notificationsBox = new NotificationsBox();
    notificationsBox.connect('wake-up-screen', () => this.emit('wake-up-screen'));
    const ownInput = [this.controls.actor, notificationsBox, this.promptBox];

    this.monument = new Monument({ auth: this.promptBox, side: notificationsBox, controls: this.controls.actor, widgets: this.widgets.actor });
    this.monument.actor.set_pivot_point(0.5, 0.5);
    this.add_child(this.monument.actor);
    this.sheet = new GlassSheet({ glass: this.frost, riders: [this.monument.actor] });
    this.wake = new MonumentWake({
      actor: this,
      layout: this.monument.layout,
      actionMode: Shell.ActionMode.UNLOCK_SCREEN,
      preparePrompt: () => this.ensureAuthPrompt(),
      asleep: () => this.restAuthPrompt(),
      focusPrompt: typed => this.authPrompt!.focus(typed),
      pull: {
        allowed: () => !Main.screenShield.locked && slides(this.look.look),
        progress: () => this.sheet.progress,
        follow: progress => this.sheet.follow(progress),
        release: away => (away ? this.emit('unlocked') : this.sheet.slide(false)),
      },
    });
    this.repaint();
    this.unwatchLook = this.look.watch(() => this.repaint());
    longPress(this, () => this.askToEdit(), event => {
      const target = global.stage.get_event_actor(event);
      const pressed = event.type() === Clutter.EventType.TOUCH_BEGIN || event.get_button() === Clutter.BUTTON_PRIMARY;
      return pressed && !!target && !ownInput.some(part => part.contains(target));
    });

    this.fingerprint = new PromptFingerprint({
      userName: this.userName,
      promptShown: () => this.wake.promptShown,
      chosen: () => this.way === 'fingerprint',
      passwordAllowed: () => allowsPassword(this.ways),
      unlock: () => this.unlockWithFingerprint(),
    });
    getLoginManager().connectObject('lid-changed', () => this.pickAgain(), this);

    Main.ctrlAltTabManager.addGroup(this, 'ctrl-alt-tab-unlock', 'dialog-password-symbolic');
    Main.keyboard.connectObject('visibility-changed', () => {
      this.monument.keyboardHeight = Main.keyboard.visible ? Main.layoutManager.keyboardBox.height : 0;
    }, this);

    this.idleWatchId = this.idleMonitor.add_idle_watch(IDLE_TIMEOUT * 1000, () => {
      if (this.promptActive && this.allowCancel) this.authPrompt!.cancel();
    });

    Main.screenShield.connectObject('lock-screen-shown', () => {
      void this.learnWays().then(() => this.fingerprint.start());
      this.schedulePrewarm();
    }, this);

    this.connect('destroy', () => this.onDestroy());
  }

  /** Whether unlocking should open the lock screen editor, as someone asked by holding the lock screen. */
  get editsAfterUnlock(): boolean {
    return this.editRequested;
  }

  private askToEdit(): void {
    this.editRequested = true;
    this.wake.wake();
    this.authPrompt!.focus();
  }

  private schedulePrewarm(): void {
    if (!this.prewarmId) this.prewarmLater(() => this.prewarmPrompt());
  }

  private prewarmLater(step: () => void): void {
    this.prewarmId = GLib.idle_add(GLib.PRIORITY_LOW, () => {
      this.prewarmId = 0;
      step();
      return GLib.SOURCE_REMOVE;
    });
  }

  private prewarmPrompt(): void {
    const page = this.promptBox;
    if (this.promptActive || page.get_n_children()) return;
    this.createAuthPrompt();
    Shell.util_set_hidden_from_pick(page, true);
    page.show();
    this.prewarmLater(() => {
      Shell.util_paint_offscreen(page);
      Shell.util_set_hidden_from_pick(page, false);
      page.visible = page.opacity > 0;
    });
  }

  private async learnWays(): Promise<void> {
    this.ways = await fetchWays(this.user.get_uid());
    this.fingerprint.enrolled = this.ways.includes('fingerprint');
    if (!this.promptActive) this.use(pickMethod(this.ways, rememberedMethod(), getLoginManager().lidClosed));
  }

  private pickAgain(): void {
    if (this.authPrompt?.typed) return;
    this.choose(pickMethod(this.ways, rememberedMethod(), getLoginManager().lidClosed));
  }

  private use(way: SignInMethod): void {
    this.way = way;
    this.authPrompt?.setWays(usableWays(this.ways, getLoginManager().lidClosed), way);
    this.fingerprint.sync(true);
  }

  private choose(way: string): void {
    this.use(way as SignInMethod);
    if (this.way === 'fingerprint') this.fingerprint.start();
    if (this.promptActive) this.converse();
  }

  /**
   * Runs the authenticator rules that go with the chosen way: the password's alongside the
   * fingerprint reader when the password may sign in, nothing else beside it when it may not.
   */
  private converse(): void {
    const mode = MODES[this.way] ?? (allowsPassword(this.ways) ? 'lock-screen' : null);
    if (mode === this.running) return;
    this.running = mode;
    if (mode) {
      this.authentication.useMode(mode);
      this.authPrompt!.begin(this.userName);
    } else {
      this.authentication.cancel();
    }
  }

  private createAuthPrompt(): AuthPrompt {
    if (this.authPrompt) return this.authPrompt;
    const prompt = new AuthPrompt(this.authentication);
    prompt.connect('cancelled', () => this.fail());
    prompt.connect('use-way', (_prompt, way: string) => this.choose(way));
    prompt.connect('succeeded', () => {
      if (!this.fingerprint.matched) rememberMethod(this.way === 'fingerprint' ? 'password' : this.way);
      this.fingerprint.cancel();
      this.emit('unlocked');
    });
    prompt.setUser(this.user);
    prompt.alignTo(alignment(this.look.look.places.signIn));
    prompt.setWays(usableWays(this.ways, getLoginManager().lidClosed), this.way);
    this.promptBox.add_child(prompt);
    this.authPrompt = prompt;
    return prompt;
  }

  private ensureAuthPrompt(): void {
    if (this.promptActive) return;
    const prompt = this.createAuthPrompt();
    this.promptActive = true;
    this.fingerprint.attach(prompt);
    this.converse();
  }

  private unlockWithFingerprint(): void {
    rememberMethod('fingerprint');
    this.authentication.cancel();
    if (this.promptActive) this.authPrompt!.succeed();
    else this.emit('unlocked');
  }

  private restAuthPrompt(): void {
    this.editRequested = false;
    if (!this.promptActive) return;

    const focus = global.stage.key_focus;
    if (focus === null || this.authPrompt!.contains(focus)) this.grab_key_focus();

    this.promptActive = false;
    this.running = null;
    this.authentication.cancel();
    this.fingerprint.detach();
  }

  private repaint(): void {
    this.authPrompt?.alignTo(alignment(this.look.look.places.signIn));
    this.widgets.show(this.look.look.widgets);
    this.monument.paint(this.look.look, this.backdrop.samples);
  }

  private fail(): void {
    this.editRequested = false;
    this.wake.sleep();
    this.emit('failed');
  }

  lift(locking: boolean, onComplete: () => void): void {
    const ui = this.monument.actor;
    for (const actor of [this.frost, ui]) actor.remove_all_transitions();
    if (slides(this.look.look)) {
      for (const actor of [this.frost, ui]) actor.set({ opacity: 255, scale_x: 1, scale_y: 1 });
      if (locking) this.sheet.follow(1);
      this.sheet.slide(!locking, () => onComplete());
      return;
    }
    this.sheet.follow(0);
    if (reducedMotion()) {
      this.frost.set({ opacity: 255, scale_x: 1, scale_y: 1 });
      ui.set({ scale_x: 1, scale_y: 1 });
      ui.opacity = locking ? 0 : 255;
      ui.ease({ opacity: locking ? 255 : 0, duration: LIFT_TIME * UI_SHARE, curve: Curve.decelerate, onComplete });
      return;
    }
    const frostScale = locking ? FROST_SCALE : 1;
    const uiScale = locking ? 1 : UI_SCALE;
    this.frost.set({ opacity: locking ? 0 : 255, scale_x: locking ? 1 : FROST_SCALE, scale_y: locking ? 1 : FROST_SCALE });
    ui.set({ opacity: locking ? 0 : 255, scale_x: locking ? UI_SCALE : 1, scale_y: locking ? UI_SCALE : 1 });
    this.frost.ease({ opacity: locking ? 255 : 0, scale_x: frostScale, scale_y: frostScale, duration: LIFT_TIME, curve: Curve.decelerate, onComplete });
    ui.ease({
      opacity: locking ? 255 : 0, scale_x: uiScale, scale_y: uiScale,
      duration: LIFT_TIME * UI_SHARE, delay: locking ? LIFT_TIME * UI_DELAY : 0, curve: Curve.decelerate,
    });
  }

  rest(): void {
    for (const actor of [this.frost, this.monument.actor]) {
      actor.remove_all_transitions();
      actor.set({ opacity: 255, scale_x: 1, scale_y: 1 });
    }
    this.sheet.follow(0);
    if (!slides(this.look.look)) this.frost.set({ scale_x: FROST_SCALE, scale_y: FROST_SCALE });
  }

  private onDestroy(): void {
    this.unwatchLook();
    getLoginManager().disconnectObject(this);
    if (this.prewarmId) GLib.Source.remove(this.prewarmId);
    this.popModal();
    this.controls.destroy();
    this.idleMonitor.remove_watch(this.idleWatchId);
    this.authentication.destroy();
    this.fingerprint.destroy();
  }

  openPowerMenu(): void {
    this.controls.openPowerMenu();
  }

  cancel(): void {
    if (this.promptActive) this.authPrompt!.cancel();
  }

  open(): void {
    this.show();

    if (this.isModal) return;

    this.grab = Main.pushModal(Main.uiGroup, { actionMode: Shell.ActionMode.UNLOCK_SCREEN });
    this.isModal = true;
  }

  popModal(): void {
    if (!this.isModal) return;
    Main.popModal(this.grab!);
    this.grab = null;
    this.isModal = false;
  }
}

