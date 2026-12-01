import type GObject from 'gi://GObject';
import type Polkit from 'gi://Polkit';
import PolkitAgent from 'gi://PolkitAgent';

import * as Signals from '../../core/runtime/signals.js';
import type { AuthenticationSignals } from '../prompt/authentication.js';

const CONFIRM_QUESTION = /^Confirm with \([a-z/-]+\): $/;

/**
 * One way of confirming it's an administrator, through polkit's helper and the computer's
 * `polkit-1` rules, which first ask which way to use. Each `begin` starts the rules afresh.
 */
export class PolkitAuthentication extends Signals.EventEmitter {
  declare connect: GObject.SignalMethods<this, AuthenticationSignals>['connect'];
  declare emit: GObject.SignalMethods<this, AuthenticationSignals>['emit'];

  private session: PolkitAgent.Session | null = null;
  identity: Polkit.Identity | null = null;

  constructor(private readonly cookie: string, public way: string) {
    super();
  }

  begin(_userName: string): void {
    this.cancel();
    const session = new PolkitAgent.Session({ identity: this.identity!, cookie: this.cookie });
    session.connectObject(
      'request', (_session: PolkitAgent.Session, text: string, echoOn: boolean) => this.onRequest(session, text, echoOn),
      'show-info', (_session: PolkitAgent.Session, text: string) => this.emit('message', text, false),
      'show-error', (_session: PolkitAgent.Session, text: string) => this.emit('message', text, true),
      'completed', (_session: PolkitAgent.Session, gained: boolean) => this.onCompleted(session, gained),
      this);
    this.session = session;
    session.initiate();
  }

  answer(response: string): void {
    this.session?.response(response);
  }

  cancel(): void {
    if (!this.session) return;
    this.session.disconnectObject(this);
    this.session.cancel();
    this.session = null;
  }

  destroy(): void {
    this.cancel();
  }

  private onRequest(session: PolkitAgent.Session, text: string, echoOn: boolean): void {
    if (echoOn && CONFIRM_QUESTION.test(text)) session.response(this.way);
    else this.emit('question', text, !echoOn);
  }

  private onCompleted(session: PolkitAgent.Session, gained: boolean): void {
    session.disconnectObject(this);
    if (this.session === session) this.session = null;
    if (gained) this.emit('succeeded');
    else this.emit('failed', true, '');
  }
}
