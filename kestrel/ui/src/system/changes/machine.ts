import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import { MessageDialogContent } from '../../shared/dialogs/dialog.js';
import { ModalDialog } from '../../shared/dialogs/modalDialog.js';
import { t } from '../../shared/i18n/index.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const MACHINES = 'com.lantharos.Machines1';
const MACHINES_PATH = '/com/lantharos/Machines1';
const ACTIONS = {
  stop: 'machines-review-stop',
  delete: 'machines-review-delete',
  run: 'machines-review-run',
  drive: 'machines-review-drive',
  restore: 'machines-review-restore',
  change: 'machines-review-change',
} as const;

export type Action = keyof typeof ACTIONS;

export const isAction = (action: string): action is Action => Object.hasOwn(ACTIONS, action);

/** The name the person gave one of their machines, or null when there's no such machine. */
export async function machineName(id: string): Promise<string | null> {
  try {
    const reply = await Gio.DBus.session.call(MACHINES, MACHINES_PATH, MACHINES, 'Machine', new GLib.Variant('(s)', [id]),
      new GLib.VariantType('(s)'), Gio.DBusCallFlags.NONE, -1, null);
    const [machine] = reply.deepUnpack() as [string];
    return (JSON.parse(machine) as { name: string }).name;
  } catch {
    return null;
  }
}

/** Lets the program behind `caller` do exactly this once. */
export async function grant(caller: string, id: string, action: Action, detail: string): Promise<void> {
  await Gio.DBus.session.call(MACHINES, MACHINES_PATH, MACHINES, 'Grant', new GLib.Variant('(ssss)', [caller, id, action, detail]),
    null, Gio.DBusCallFlags.NONE, -1, null);
}

interface Answers {
  approve(): void;
  decline(): void;
}

/** Asks whether a program may do one thing to one of your virtual machines. */
export class MachineDialog {
  private answered = false;
  private readonly modal = new ModalDialog({ styleClass: 'kestrel-portal-dialog kestrel-changes-dialog', prompt: true, whileLocked: 'refuse' });

  constructor(machine: string, action: Action, detail: string, requester: string | null, private readonly answers: Answers) {
    const title = t(ACTIONS[action], { requester: requester ?? t('machines-review-program'), machine });
    this.modal.contentLayout.add_child(new MessageDialogContent({ title, description: t('machines-review-once'), icon_name: 'computer-symbolic' }));
    if (detail) {
      const label = new St.Label({ text: detail, style_class: 'kestrel-portal-row-subtitle', x_expand: true });
      label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
      label.clutter_text.line_wrap = true;
      const row = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-portal-row', x_expand: true });
      row.add_child(label);
      this.modal.contentLayout.add_child(row);
    }
    this.modal.addButton({ label: t('machines-review-decline'), action: () => this.answer(false), default: true });
    this.modal.addButton({ label: t('machines-review-approve'), action: () => this.answer(true) });
    this.modal.connect('closed', () => {
      if (!this.answered) this.answers.decline();
      this.answered = true;
    });
  }

  open(): boolean {
    if (this.modal.open()) return true;
    this.modal.destroy();
    return false;
  }

  close(): void {
    this.answered = true;
    this.modal.close();
  }

  private answer(approved: boolean): void {
    if (this.answered) return;
    this.answered = true;
    if (approved) this.answers.approve();
    else this.answers.decline();
    this.modal.close();
  }
}
