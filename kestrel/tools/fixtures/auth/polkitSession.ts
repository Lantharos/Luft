import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Polkit from 'gi://Polkit';
import PolkitAgent from 'gi://PolkitAgent';

import {delay, INSTRUCTION, MAX_TRIES, openReader, type Reader, RETRIES} from './fprintdPam.js';

export const POLKIT_PASSWORD = 'correct horse';
export const POLKIT_KEY_PIN = '2468';
export const POLKIT_CARD_PIN = '1357';
const FAILURE_DELAY = 400;
const TOUCH_TIME = 1500;
const INSERT_TIME = 1500;
const PASSWORD_QUESTION = 'Password: ';

function userName(identity: Polkit.Identity) {
  const uid = (identity as Polkit.UnixUser).get_uid();
  return uid === new Gio.Credentials().get_unix_user() ? GLib.get_user_name() : String(uid);
}

function helperConnection() {
  const address = Gio.dbus_address_get_for_bus_sync(Gio.BusType.SYSTEM, null);
  return Gio.DBusConnection.new_for_address_sync(address,
    Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, null, null);
}

function ways(bus: Gio.DBusConnection, identity: Polkit.Identity) {
  const reply = bus.call_sync('com.lantharos.SignIn1', '/com/lantharos/SignIn1', 'com.lantharos.SignIn1', 'Ways',
    new GLib.Variant('(u)', [(identity as Polkit.UnixUser).get_uid()]), null, Gio.DBusCallFlags.NONE, -1, null);
  return reply.deepUnpack<[string[]]>()[0];
}

/**
 * Stands in for polkit's helper running Luft's `polkit-1` rules: it asks which way to confirm
 * with when there's more than one, then runs the key's, card's, reader's or password's steps.
 */
export class StandInSession extends PolkitAgent.Session {
  static {
    GObject.registerClass(this);
  }

  private closed: Promise<void> = Promise.resolve();
  private close: () => void = () => {};
  private answered: (response: string) => void = () => {};
  private reader: Reader | null = null;
  private bus: Gio.DBusConnection | null = null;
  private done = false;
  private asked = false;

  override initiate(): void {
    this.closed = new Promise(resolve => (this.close = resolve));
    this.bus = helperConnection();
    void this.converse().catch(() => this.complete(false));
  }

  override response(response: string): void {
    if (!this.asked || this.done) return;
    this.asked = false;
    this.answered(response);
  }

  override cancel(): void {
    this.complete(false);
  }

  private ask(text: string, echoOn: boolean) {
    const answer = new Promise<string>(resolve => (this.answered = resolve));
    this.asked = true;
    this.emit('request', text, echoOn);
    return Promise.race([answer, this.closed.then(() => Promise.reject(new Error('cancelled')))]);
  }

  private async converse() {
    const offered = ways(this.bus!, this.identity);
    if (!offered.length) {
      this.emit('show-error', 'Password sign-in is turned off');
      this.complete(false);
      return;
    }
    const answer = offered.length > 1 ? await this.ask(`Confirm with (${offered.join('/')}): `, true) : offered[0];
    const way = offered.includes(answer) ? answer : offered[0];
    if (way === 'security-key') {
      this.complete(await this.pin('Security key PIN: ', POLKIT_KEY_PIN, 'Touch your security key'));
      return;
    }
    if (way === 'smart-card') {
      this.emit('show-info', 'Insert your smart card');
      await delay(INSERT_TIME);
      this.complete(await this.pin('Smart card PIN: ', POLKIT_CARD_PIN, null));
      return;
    }
    if (way === 'fingerprint' && await this.fingerprint()) {
      this.complete(true);
      return;
    }
    if (this.done) return;
    if (!offered.includes('password')) {
      this.emit('show-error', 'Password sign-in is turned off');
      this.complete(false);
      return;
    }
    const password = await this.ask(PASSWORD_QUESTION, false);
    if (password !== POLKIT_PASSWORD) await delay(FAILURE_DELAY);
    this.complete(password === POLKIT_PASSWORD);
  }

  private async pin(question: string, expected: string, touch: string | null) {
    const pin = await this.ask(question, false);
    if (pin !== expected) {
      this.emit('show-error', 'Wrong PIN');
      await delay(FAILURE_DELAY);
      return false;
    }
    if (touch) {
      this.emit('show-info', touch);
      await delay(TOUCH_TIME);
    }
    return true;
  }

  private async fingerprint() {
    this.reader = await openReader(userName(this.identity), this.closed, this.bus!).catch(() => null);
    const recognized = this.reader !== null && await this.readFingerprint(this.reader);
    this.reader?.stop();
    this.reader = null;
    return recognized;
  }

  private async readFingerprint(reader: Reader) {
    this.emit('show-info', INSTRUCTION);
    for (let tries = MAX_TRIES; ;) {
      const result = await reader.next(null);
      if (this.done) return false;
      if (result! in RETRIES) {
        this.emit('show-error', RETRIES[result!]);
        continue;
      }
      if (result === 'verify-match') return true;
      if (result !== 'verify-no-match' || --tries === 0) return false;
      this.emit('show-error', 'Failed to match fingerprint');
      await reader.verify();
      this.emit('show-info', INSTRUCTION);
    }
  }

  private complete(gained: boolean) {
    if (this.done) return;
    this.done = true;
    this.reader?.stop();
    this.reader = null;
    this.close();
    this.bus?.close(null, null);
    this.emit('completed', gained);
  }
}
