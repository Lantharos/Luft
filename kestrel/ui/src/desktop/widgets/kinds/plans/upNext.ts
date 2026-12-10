import { t } from '../../../../shared/i18n/index.js';
import { follow } from '../../core/live.js';
import { column, label, spacer } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { agenda } from './agenda.js';
import { calendarNews } from './feed.js';

const SHOWN = { small: 1, wide: 2, tall: 4, large: 4 };
type Size = keyof typeof SHOWN;

export const upNext: WidgetKind = {
  id: 'up-next',
  name: () => t('widgets-up-next'),
  category: () => t('widgets-category-calendar'),
  sizes: Object.keys(SHOWN) as Size[],
  lockScreen: false,
  ground: 'tile',
  defaults: { calendars: [] },
  options: () => [{ type: 'calendars', key: 'calendars', label: t('widgets-calendars') }],
  create: ({ size, options, pace, preview }) => {
    const roomy = size === 'tall' || size === 'large';
    const events = agenda(options.calendars, SHOWN[size as Size], preview, { days: roomy, places: size === 'large' });
    const body = column('kestrel-widget-body', [label('kestrel-widget-title', { text: t('widgets-up-next') }), events.actor, spacer()]);
    follow(body, pace, [everyMinute, calendarNews], events.update);
    return body;
  },
};
