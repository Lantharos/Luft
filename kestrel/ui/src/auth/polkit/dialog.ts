import AccountsService from 'gi://AccountsService';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Polkit from 'gi://Polkit';
import St from 'gi://St';

import * as KestrelUi from '../../kestrelUi.js';
import { appIcon } from '../../appearance/icons/appIcons.js';
import { getLoginManager } from '../../session/actions/loginManager.js';
import { identifyProcess, launchingApp, verifiedApp } from '../../shared/apps/identity.js';
import { MessageDialogContent } from '../../shared/dialogs/dialog.js';
import { ModalDialog, State } from '../../shared/dialogs/modalDialog.js';
import type { SignInMethod } from '../lockScreen/signInMethod.js';
import { AuthPrompt } from '../prompt/authPrompt.js';
import { matchShown } from '../prompt/fingerprintGlyph.js';
import { PromptFingerprint } from '../prompt/promptFingerprint.js';
import { allowsPassword, fetchWays, pickMethod, usableWays } from '../prompt/ways.js';
import { Administrators } from './administrators.js';
import { PolkitAuthentication } from './authentication.js';

const APP_ICON_SIZE = 44;
const DEFAULT_ICON = 'security-high-symbolic';
const ROOT = 0;

export interface Request {
  actionId: string;
  message: string;
  iconName: string;
  cookie: string;
  uids: number[];
  details: Record<string, string>;
}

const ME = new Gio.Credentials().get_unix_user();

function administrators(uids: number[]): number[] {
  const people = uids.filter(uid => uid !== ROOT);
  return people.length ? people : [ROOT];
}

function header({ message, iconName, details }: Request): MessageDialogContent {
  const subject = Number(details['polkit.subject-pid'] ?? 0);
  const identity = identifyProcess(subject);
  const { name, app } = launchingApp(subject) ?? (identity ? verifiedApp(identity) : { name: null, app: null });
  const content = new MessageDialogContent({
    title: app ? KestrelUi.t('polkit-allow-app-title', { app: name! }) : KestrelUi.t('polkit-allow-title'),
    description: message,
  });
  if (app) content.insert_child_at_index(appIcon(app, APP_ICON_SIZE, { style_class: 'kestrel-dialog-app-icon', x_align: Clutter.ActorAlign.START }), 0);
  else content.iconName = iconName || DEFAULT_ICON;
  return content;
}

export namespace AuthenticationDialog {
  export interface Signals extends ModalDialog.Signals {
    'done': (dismissed: boolean) => void;
  }
}

/**
 * Asks an administrator to allow a change, in the same ways the lock screen offers: a security
 * key, a smart card, a fingerprint or the password, opening on the best one they have.
 */
export class AuthenticationDialog extends ModalDialog {
  static [GObject.signals] = {
    'done': { param_types: [GObject.TYPE_BOOLEAN] },
  };

  static {
    GObject.registerClass(this);
  }

  declare connect: GObject.SignalMethods<this, AuthenticationDialog.Signals>['connect'];
  declare emit: GObject.SignalMethods<this, AuthenticationDialog.Signals>['emit'];

  private readonly authentication: PolkitAuthentication;
  private readonly reader: PolkitAuthentication;
  private readonly fingerprint: PromptFingerprint;
  private readonly authPrompt: AuthPrompt;
  private readonly allowButton: St.Button;
  private user: AccountsService.User | null = null;
  private uid = ROOT;
  private ways: SignInMethod[] = ['password'];
  private way: SignInMethod = 'password';
  private running: string | null = null;
  private confirming = false;
  private finished = false;
  private announced = false;
  private holdId = 0;

  constructor(private readonly request: Request) {
    super({ styleClass: 'prompt-dialog polkit-dialog', prompt: true });

    const choices = administrators(request.uids);
    const chosen = request.uids.includes(ME) ? ME : choices[0];
    this.authentication = new PolkitAuthentication(request.cookie, 'password');
    this.reader = new PolkitAuthentication(request.cookie, 'fingerprint');
    this.authPrompt = new AuthPrompt(this.authentication, { person: false });
    this.authPrompt.set({ x_expand: true, x_align: Clutter.ActorAlign.FILL });
    this.fingerprint = new PromptFingerprint({
      userName: '',
      conversation: this.reader,
      promptShown: () => true,
      chosen: () => this.way === 'fingerprint',
      passwordAllowed: () => allowsPassword(this.ways),
      unlock: () => this.recognized(),
    });
    this.fingerprint.attach(this.authPrompt);

    const content = header(request);
    const form = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-dialog-form' });
    content.add_child(form);
    this.contentLayout.add_child(content);
    if (chosen !== ME) {
      const people = new Administrators(choices, chosen);
      people.connect('chosen', (_people, uid) => this.select(uid));
      form.add_child(people);
    }
    form.add_child(this.authPrompt);

    this.addButton({ label: KestrelUi.t('polkit-cancel'), action: () => this.cancel(), key: Clutter.KEY_Escape });
    this.allowButton = this.addButton({ label: KestrelUi.t('polkit-allow'), action: () => this.allow(), reactive: false });
    this.allowButton.add_style_class_name('suggested-action');
    this.allowButton.bind_property('reactive', this.allowButton, 'can-focus', GObject.BindingFlags.SYNC_CREATE);

    this.authPrompt.connect('changed', () => this.syncAllow());
    this.authPrompt.connect('cancelled', () => this.cancel());
    this.authPrompt.connect('use-way', (_prompt, way: string) => this.choose(way as SignInMethod));
    this.authPrompt.connect('succeeded', () => this.finish(false));
    getLoginManager().connectObject('lid-changed', () => this.pickAgain(), this);

    this.connect('closed', () => this.release());
    this.connect('notify::state', () => {
      if (this.announced || this.state !== State.OPENING) return;
      this.announced = true;
      KestrelUi.playSound('notification-low');
    });

    this.select(chosen);
  }

  cancel(): void {
    this.finish(true);
  }

  override close(): void {
    if (this.state === State.CLOSED) this.release();
    super.close();
  }

  private select(uid: number): void {
    this.uid = uid;
    this.user?.disconnectObject(this);
    this.user = AccountsService.UserManager.get_default().get_user_by_id(uid);
    this.confirming = false;
    this.running = null;
    this.authentication.cancel();
    this.fingerprint.cancel();
    this.fingerprint.enrolled = false;
    const identity = Polkit.UnixUser.new(uid);
    this.authentication.identity = identity;
    this.reader.identity = identity;
    this.user.connectObject('notify::is-loaded', () => void this.begin(), this);
    if (this.user.is_loaded) void this.begin();
  }

  private async begin(): Promise<void> {
    const uid = this.uid;
    const user = this.user!;
    user.disconnectObject(this);
    if (user.get_password_mode() === AccountsService.UserPasswordMode.NONE) {
      this.confirming = true;
      this.authPrompt.hide();
      this.syncAllow();
      this.appear();
      return;
    }
    const ways = await fetchWays(uid);
    if (uid !== this.uid || this.finished) return;
    this.ways = ways;
    this.fingerprint.enrolled = ways.includes('fingerprint');
    this.use(pickMethod(ways, null, getLoginManager().lidClosed));
    this.fingerprint.start();
    this.converse();
    this.appear();
  }

  private pickAgain(): void {
    if (!this.authPrompt.typed) this.choose(pickMethod(this.ways, null, getLoginManager().lidClosed));
  }

  private use(way: SignInMethod): void {
    this.way = way;
    this.authPrompt.setWays(usableWays(this.ways, getLoginManager().lidClosed), way);
    this.fingerprint.sync(true);
  }

  private choose(way: SignInMethod): void {
    this.use(way);
    if (way === 'fingerprint') this.fingerprint.start();
    this.converse();
  }

  /**
   * Runs the rules for the chosen way: the password's beside the fingerprint reader when the
   * password may confirm it, nothing else beside the reader when it may not.
   */
  private converse(): void {
    const way = this.way === 'fingerprint' ? (allowsPassword(this.ways) ? 'password' : null) : this.way;
    if (way === this.running) return;
    this.running = way;
    if (!way) {
      this.authentication.cancel();
      return;
    }
    this.authentication.way = way;
    this.authPrompt.begin(this.user!.get_user_name());
  }

  private appear(): void {
    if (!this.open()) {
      log(`polkitAuthenticationAgent: Failed to show modal dialog. Dismissing authentication request for action-id ${this.request.actionId} cookie ${this.request.cookie}`);
      this.finish(true);
      return;
    }
    this.authPrompt.focus();
  }

  private recognized(): void {
    this.authentication.cancel();
    this.reactive = false;
    this.holdId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, matchShown(), () => {
      this.holdId = 0;
      this.finish(false);
      return GLib.SOURCE_REMOVE;
    });
  }

  private allow(): void {
    if (!this.confirming) {
      this.authPrompt.submit();
      return;
    }
    this.confirming = false;
    this.authentication.way = 'password';
    this.authPrompt.begin(this.user!.get_user_name());
  }

  private syncAllow(): void {
    this.allowButton.reactive = this.confirming || this.authPrompt.typed;
  }

  private finish(dismissed: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.emit('done', dismissed);
  }

  private release(): void {
    if (this.holdId) GLib.source_remove(this.holdId);
    this.holdId = 0;
    this.user?.disconnectObject(this);
    getLoginManager().disconnectObject(this);
    this.authentication.destroy();
    this.fingerprint.destroy();
  }
}
