import type { Extension, View, WidgetLayout } from '@luft/extension-api';

import type { FocusSession, Granted } from './session.js';
import { minutesLeft, timeOfDay } from './time.js';

const RING = 72;

function ring({ t }: Extension<Granted>, session: FocusSession, size: number): View {
  return { type: 'ring', value: session.active ? session.progress : 0, size, thickness: 6, text: t('minutes-left', { minutes: minutesLeft(session.left) }) };
}

function buttons({ t }: Extension<Granted>, session: FocusSession): View[] {
  if (!session.active) return [{ type: 'button', label: t('start'), style: 'primary', small: true, onActivate: () => session.start() }];
  return [
    session.paused
      ? { type: 'button', label: t('resume'), style: 'primary', small: true, onActivate: () => session.resume() }
      : { type: 'button', label: t('pause'), small: true, onActivate: () => session.pause() },
    { type: 'button', label: t('end'), style: 'flat', small: true, onActivate: () => session.finish() },
  ];
}

/** The widget on the desktop: how far the session is, and buttons to start, pause or end it. */
export function widget(extension: Extension<Granted>, session: FocusSession, layout: WidgetLayout): View {
  const { t } = extension;
  if (layout.size === 'small')
    return { type: 'column', spacing: 10, align: 'center', children: [{ type: 'spacer' }, ring(extension, session, RING), { type: 'row', spacing: 4, children: buttons(extension, session).slice(0, 1) }] };
  const detail = !session.active ? t('before-held') : session.paused ? t('paused') : t('until', { time: timeOfDay(session.endsAt!) });
  const row: View = {
    type: 'row', spacing: 16, align: 'center',
    children: [
      ring(extension, session, RING + 16),
      {
        type: 'column', spacing: 6, align: 'start',
        children: [
          { type: 'text', text: t('focus'), style: 'title' },
          { type: 'text', text: detail, style: 'caption', maxWidth: layout.width - RING - 72 },
          { type: 'row', spacing: 6, children: buttons(extension, session) },
        ],
      },
    ],
  };
  return { type: 'column', spacing: 0, children: [{ type: 'spacer' }, row, { type: 'spacer' }] };
}
