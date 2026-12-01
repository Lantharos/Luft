import Clutter from 'gi://Clutter';

import { MessageDialogContent } from '../../../shared/dialogs/dialog.js';
import { ModalDialog } from '../../../shared/dialogs/modalDialog.js';
import { t } from '../../../shared/i18n/index.js';

export function confirmEmptyTrash(items: number, empty: () => void): void {
  const dialog = new ModalDialog({ styleClass: 'kestrel-desktop-dialog' });
  dialog.contentLayout.add_child(new MessageDialogContent({
    title: t('desktop-icons-empty-trash-title'),
    description: t('desktop-icons-empty-trash-description', { count: items }),
    icon_name: 'user-trash-symbolic',
  }));
  dialog.setButtons([
    { label: t('desktop-icons-cancel'), key: Clutter.KEY_Escape, action: () => dialog.close() },
    { label: t('desktop-icons-empty-trash'), default: true, action: () => { dialog.close(); empty(); } },
  ]);
  dialog.open();
}
