import type { Extension, MediaPlayer, View, WidgetLayout } from '@luft/extension-api';

import { controls, cover } from './element.js';
import type { Following } from './following.js';

type Granted = 'taskbar' | 'media' | 'popups';

const SMALL_COVER = 64;
const PADDING = 40;

function words(extension: Extension<Granted>, player: MediaPlayer, width: number): View {
  return {
    type: 'column', spacing: 0, align: 'start',
    children: [
      { type: 'text', text: player.title, style: 'title', maxWidth: width, marquee: true },
      { type: 'text', text: player.artist || extension.t('unknown-artist'), style: 'caption', maxWidth: width },
    ],
  };
}

function progress(following: Following, player: MediaPlayer): View[] {
  return player.length ? [{ type: 'progress', value: following.position(player) / player.length }] : [];
}

function nothing(extension: Extension<Granted>): View {
  return {
    type: 'column', spacing: 8, align: 'start',
    children: [{ type: 'spacer' }, { type: 'icon', icon: 'audio-x-generic-symbolic', size: 28 }, { type: 'text', text: extension.t('nothing-playing'), style: 'caption' }],
  };
}

/** The widget on the desktop: the cover, the track and its controls, more of each as it grows. */
export function widget(extension: Extension<Granted>, following: Following, layout: WidgetLayout): View {
  const player = following.player;
  if (!player) return nothing(extension);
  const inner = layout.width - PADDING;
  if (layout.size === 'small')
    return { type: 'column', spacing: 6, align: 'start', children: [cover(player, SMALL_COVER, 12), { type: 'spacer' }, words(extension, player, inner)] };
  if (layout.size === 'wide') {
    const side = layout.height - PADDING;
    return {
      type: 'row', spacing: 14, align: 'fill',
      children: [
        cover(player, side, 14),
        {
          type: 'column', spacing: 6, align: 'fill',
          children: [words(extension, player, inner - side - 14), { type: 'spacer' }, ...progress(following, player), controls(extension, player)],
        },
      ],
    };
  }
  return {
    type: 'column', spacing: 10, align: 'fill',
    children: [
      player.artwork ? { type: 'image', path: player.artwork, width: inner, height: inner, radius: 16, fill: true } : { type: 'spacer' },
      words(extension, player, inner),
      ...progress(following, player),
      controls(extension, player),
    ],
  };
}
