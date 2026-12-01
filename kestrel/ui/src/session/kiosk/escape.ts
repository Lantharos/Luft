import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from '../../core/main.js';
import { MessageDialogContent } from '../../shared/dialogs/dialog.js';
import { ModalDialog } from '../../shared/dialogs/modalDialog.js';
import { t } from '../../shared/i18n/index.js';
import { askKiosk } from './service.js';

const SHORTCUT = '<Control><Alt><Shift>Delete';

export interface Choice {
  label: string;
  run: () => void;
}

/**
 * The way out of a kiosk or one-app session: a key combination nobody presses by chance, which
 * asks for an administrator and then offers them `choices`.
 */
export class Escape {
  private readonly action: number;
  private readonly activated: number;
  private asking = false;

  constructor(private readonly choices: () => Choice[]) {
    this.action = global.display.grab_accelerator(SHORTCUT, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT | Meta.KeyBindingFlags.NON_MASKABLE);
    const name = Meta.external_binding_name_for_action(this.action);
    Main.wm.allowKeybinding(name, Shell.ActionMode.ALL);
    Main.wm.allowInKiosk(name);
    this.activated = global.display.connect('accelerator-activated', (_display, action: number) => {
      if (action === this.action) void this.ask();
    });
  }

  private async ask(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    try {
      await askKiosk('Authorize');
      this.offer();
    } catch (error) {
      console.debug(`No administrator for the escape: ${error}`);
    } finally {
      this.asking = false;
    }
  }

  private offer(): void {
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
    dialog.open();
  }

  destroy(): void {
    global.display.disconnect(this.activated);
    global.display.ungrab_accelerator(this.action);
  }
}
