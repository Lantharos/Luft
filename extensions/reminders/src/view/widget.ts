import type { Extension, View, WidgetLayout } from '@luft/extension-api';

import { sectionsOf } from '../model/sections.js';
import type { Granted, Reminders } from '../reminders.js';
import { reminderRow } from './rows.js';
import { ICON } from './element.js';

const ROW_HEIGHT = 48;
const HEADER = 72;

/** The widget on the desktop: what's due and coming, as many as fit, each with a circle to mark it done. */
export function widget(extension: Extension<Granted>, reminders: Reminders, layout: WidgetLayout, open: (id: string) => void): View {
  const now = Date.now();
  const { overdue, today, upcoming, undated } = sectionsOf(reminders.all, now, reminders.rules);
  const fits = Math.max(1, Math.floor((layout.height - HEADER) / ROW_HEIGHT));
  const shown = [...overdue, ...today, ...upcoming, ...undated].slice(0, fits);
  return {
    type: 'column', spacing: 4,
    children: [
      { type: 'row', spacing: 8, children: [{ type: 'icon', icon: ICON, size: 18 }, { type: 'text', text: extension.t('reminders'), style: 'title' }] },
      ...shown.length
        ? shown.map(reminder => reminderRow(extension, reminder, now, { done: () => reminders.complete(reminder.id), toggle: () => open(reminder.id) }))
        : [{ type: 'spacer' } as const, { type: 'text' as const, text: extension.t('empty'), style: 'caption' as const }, { type: 'spacer' } as const],
    ],
  };
}
