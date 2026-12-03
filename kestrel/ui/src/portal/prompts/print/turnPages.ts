import { t } from '../../../shared/i18n/index.js';
import { openDialog } from '../../core/dialog.js';
import { SUCCESS, type Dismissal } from '../../core/request.js';

export async function turnPages(dismissal: Dismissal, printer: string): Promise<number> {
  const [response] = await openDialog(dismissal, {
    title: t('print-turn-pages-title'),
    description: t('print-turn-pages-description', { printer }),
    icon: 'printer-symbolic',
  }, dialog => {
    dialog.buttons([
      { label: t('portal-cancel'), action: dialog.cancel },
      { label: t('print-turn-pages-continue'), action: () => dialog.finish(SUCCESS), default: true },
    ]);
  });
  return response;
}
