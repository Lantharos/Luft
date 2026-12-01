import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from '../../core/main.js';
import { MessageDialogContent } from '../../shared/dialogs/dialog.js';
import { ModalDialog } from '../../shared/dialogs/modalDialog.js';
import { t } from '../../shared/i18n/index.js';
import { getLoginManager } from '../actions/loginManager.js';
import { cornerHold } from './cornerHold.js';
import { askKiosk, onAdministratorArrived } from './service.js';

const SHORTCUT = '<Control><Alt><Shift>Delete';

export interface Choice {
  label: string;
  run: () => void;
}

/**
 * The way out of a kiosk or one-app session: a key combination nobody presses by chance, a
 * finger held still in the top corner, or an administrator's security key or smart card. Each
 * asks for an administrator and then offers them `choices`.
 */
export class Escape {
  private readonly action: number;
  private readonly activated: number;
  private readonly stopHolding: () => void;
  private readonly stopListening: () => void;
  private asking = false;

  constructor(private readonly choices: () => Choice[]) {
    this.action = global.display.grab_accelerator(SHORTCUT, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT | Meta.KeyBindingFlags.NON_MASKABLE);
    const name = Meta.external_binding_name_for_action(this.action);
    Main.wm.allowKeybinding(name, Shell.ActionMode.ALL);
    Main.wm.allowInKiosk(name);
    this.activated = global.display.connect('accelerator-activated', (_display, action: number) => {
      if (action === this.action) void this.ask();
    });
    this.stopHolding = cornerHold(() => void this.ask());
    this.stopListening = onAdministratorArrived(() => void this.askWhileHere());
  }

  /** Asks only while this session is the one on screen. */
  private async askWhileHere(): Promise<void> {
    const session = await getLoginManager().getCurrentSessionProxy();
    if (session?.Active === false) return;
    await this.ask();
  }

  private async ask(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    try {
      await askKiosk('Authorize');
      await this.offer();
    } catch (error) {
      console.debug(`No administrator for the escape: ${error}`);
    } finally {
      this.asking = false;
    }
  }

  private async offer(): Promise<void> {
    const dialog = new ModalDialog({ styleClass: 'kestrel-confinement-dialog' });
    dialog.contentLayout.add_child(new MessageDialogContent({
      title: t('confinement-escape-title'),
      description: t('confinement-escape-description'),
      iconName: 'system-lock-screen-symbolic',
    }));
    dialog.setButtons([
      { label: t('confinement-escape-cancel'), key: Clutter.KEY_Escape, action: () => dialog.close() },
      ...this.choices().map(({ label, run }) => ({ label, action: () => {
        dialog.close();
        run();
      } })),
    ]);
    const closed = new Promise<void>(resolve => dialog.connect('closed', () => resolve()));
    dialog.open();
    await closed;
  }

  destroy(): void {
    this.stopListening();
    this.stopHolding();
    global.display.disconnect(this.activated);
    global.display.ungrab_accelerator(this.action);
  }
}
