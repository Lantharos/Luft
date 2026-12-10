import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { column, row, spacer } from '../../core/text.js';
import type { WidgetKind } from '../../core/types.js';
import { Writing } from './writing.js';

export const PAPERS: [string, string][] = [['yellow', 'widgets-paper-yellow'], ['pink', 'widgets-paper-pink'], ['green', 'widgets-paper-green'], ['blue', 'widgets-paper-blue']];

export const stickyNote: WidgetKind = {
  id: 'sticky-note',
  name: () => t('widgets-sticky-note'),
  category: () => t('widgets-category-notes'),
  sizes: ['small', 'wide', 'tall', 'large'],
  lockScreen: false,
  ground: 'paper',
  defaults: { title: '', text: '', paper: 'yellow' },
  options: () => [{ type: 'choice', key: 'paper', label: t('widgets-sticky-note-paper'), choices: PAPERS.map(([value, name]) => ({ value, label: t(name) })) }],
  create: ({ options, save, preview }) => {
    let kept = { ...options };
    const keep = (change: Record<string, string>) => {
      kept = { ...kept, ...change };
      save(kept);
    };
    const title = new Writing('kestrel-widget-note-title', options.title as string, t('widgets-sticky-note-title'), text => keep({ title: text }), !preview, true);
    const text = new Writing('kestrel-widget-note-text', options.text as string, t('widgets-sticky-note-text'), body => keep({ text: body }), !preview);
    return column(`kestrel-widget-body kestrel-widget-paper paper-${options.paper as string}`, [title.actor, text.actor]);
  },
};

export const quickNote: WidgetKind = {
  id: 'quick-note',
  name: () => t('widgets-quick-note'),
  category: () => t('widgets-category-notes'),
  sizes: ['small', 'wide', 'tall'],
  lockScreen: false,
  ground: 'tile',
  defaults: { text: '' },
  create: ({ options, save, add, preview }) => {
    const writing = new Writing('kestrel-widget-quick-text', options.text as string, t('widgets-quick-note-placeholder'), text => save({ text }), !preview);
    const pin = new St.Button({ style_class: 'kestrel-widget-round-button', child: new St.Icon({ icon_name: 'list-add-symbolic' }), reactive: !preview,
      can_focus: !preview, accessible_name: t('widgets-quick-note-pin'), y_align: Clutter.ActorAlign.END });
    pin.connect('clicked', () => {
      const [first = '', ...rest] = writing.text.text.split('\n');
      if (!first.trim()) return;
      add('sticky-note', { title: rest.length ? first : '', text: rest.length ? rest.join('\n') : first, paper: 'yellow' });
      writing.text.text = '';
    });
    return column('kestrel-widget-body', [writing.actor, row('kestrel-widget-footer', [spacer(), pin])]);
  },
};
