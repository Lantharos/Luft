import type { View, WidgetLayout } from '@luft/extension-api';

import type { Soundscapes } from './soundscapes.js';

const ICON = 'icons/soundscapes-symbolic.svg';
const MIXES_SHOWN = 3;

function playButton({ extension: { t }, player }: Soundscapes): View {
  return {
    type: 'button', icon: player.playing ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic', iconOnly: true, style: 'primary',
    label: t(player.playing ? 'pause' : 'play'), onActivate: () => (player.playing ? player.pause() : player.play()),
  };
}

/** The widget on the desktop: the mix that plays and a button to play or pause it, with mixes to switch to when wide. */
export function widget(soundscapes: Soundscapes, layout: WidgetLayout): View {
  const { extension: { t }, player, mixes } = soundscapes;
  const heading: View = {
    type: 'column', spacing: 0, align: 'start',
    children: [
      { type: 'text', text: soundscapes.mixName(), style: 'title', maxWidth: layout.width - 40 },
      { type: 'text', text: t(player.playing ? 'playing' : 'paused'), style: 'caption' },
    ],
  };
  const top: View = { type: 'row', spacing: 8, children: [{ type: 'icon', icon: ICON, size: 24 }, { type: 'spacer' }, playButton(soundscapes)] };
  if (layout.size === 'small') return { type: 'column', spacing: 6, children: [top, { type: 'spacer' }, heading] };
  const current = soundscapes.currentMix;
  return {
    type: 'column', spacing: 8,
    children: [
      top,
      heading,
      { type: 'spacer' },
      {
        type: 'row', spacing: 6, align: 'center',
        children: mixes.all.slice(0, MIXES_SHOWN).map((mix): View => ({
          type: 'button', label: mixes.name(mix), small: true, style: mix.id === current?.id ? 'primary' : 'default', onActivate: () => soundscapes.choose(mix),
        })),
      },
    ],
  };
}
