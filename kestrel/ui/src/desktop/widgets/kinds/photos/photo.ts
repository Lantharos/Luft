import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { cornerRadius } from '../../../../appearance/glass/kestrelGlass.js';
import { createThumbnail } from '../../../../shared/display/thumbnail.js';
import { t } from '../../../../shared/i18n/index.js';
import { animateActor, Duration, stillMotion } from '../../../../shared/motion/motion.js';
import { follow, type Source } from '../../core/live.js';
import { CORNERS, scaleFactor } from '../../core/sizes.js';
import { column, label } from '../../core/text.js';
import { every } from '../../core/ticker.js';
import type { OptionField, WidgetContext, WidgetKind } from '../../core/types.js';
import { choiceOf, photosIn, picturesFolder, Shuffle } from './album.js';

const INTERVALS: Record<string, { seconds: number; name: string }> = {
  '5': { seconds: 300, name: 'widgets-photo-every-5' },
  '30': { seconds: 1800, name: 'widgets-photo-every-30' },
  '60': { seconds: 3600, name: 'widgets-photo-every-60' },
  '1440': { seconds: 86400, name: 'widgets-photo-every-1440' },
};
const STACK_TILT = [-6, 3];
const STACK_INSET = 0.07;
const STACK_CORNERS = 18;

const photoOptions = (): readonly OptionField[] => [
  { type: 'photos', key: 'source', label: t('widgets-photo-source') },
  { type: 'choice', key: 'every', label: t('widgets-photo-every'), choices: Object.entries(INTERVALS).map(([value, { name }]) => ({ value, label: t(name) })) },
];

function emptyState(): Clutter.Actor {
  const icon = new St.Icon({ icon_name: 'image-x-generic-symbolic', style_class: 'kestrel-widget-photo-icon' });
  return column('kestrel-widget-photo-empty', [icon, label('kestrel-widget-caption', { text: t('widgets-photo-none'), x_align: Clutter.ActorAlign.CENTER })],
    { x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
}

const cornersOf = (stacked: boolean) => cornerRadius(stacked ? STACK_CORNERS : CORNERS);

function card(width: number, height: number, inset: number, tilt: number, stacked: boolean): St.Widget {
  const made = new St.Widget({ style_class: `kestrel-widget-photo${stacked ? ' stacked' : ''}`, width: width - 2 * inset, height: height - 2 * inset,
    x: inset, y: inset, layout_manager: new Clutter.BinLayout(), style: `border-radius: ${cornersOf(stacked)}px;` });
  made.set_pivot_point(0.5, 0.5);
  made.rotation_angle_z = tilt;
  return made;
}

class Pictures {
  private readonly front: St.Widget;
  private readonly back: St.Widget | null;
  private readonly shuffle = new Shuffle([]);
  private readonly corners: number;
  private changedAt = 0;
  private loading = 0;

  constructor(holder: St.Widget, private readonly context: WidgetContext, stacked: boolean) {
    const { width, height } = context;
    this.corners = cornersOf(stacked);
    const inset = stacked ? Math.round(Math.min(width, height) * STACK_INSET) : 0;
    this.back = stacked ? card(width, height, inset, STACK_TILT[0], true) : null;
    this.front = card(width, height, inset, stacked ? STACK_TILT[1] : 0, stacked);
    for (const child of [this.back, this.front]) if (child) holder.add_child(child);
  }

  private get seconds(): number {
    const { source, every: interval } = choiceOf(this.context.options);
    return source === 'folder' ? (INTERVALS[interval] ?? INTERVALS['30']).seconds : 0;
  }

  stop(): void {
    this.loading++;
  }

  get sources(): Source[] {
    return this.seconds ? [every(this.seconds)] : [];
  }

  async advance(): Promise<void> {
    const shown = !!this.front.get_first_child();
    if (shown && (!this.seconds || Date.now() - this.changedAt < (this.seconds - 1) * 1000)) return;
    const loading = ++this.loading;
    const { source, folder, photo } = choiceOf(this.context.options);
    if (source === 'folder') this.shuffle.replace(await photosIn(folder || picturesFolder()));
    if (loading !== this.loading) return;
    if (this.back && !shown) await this.put(this.back, this.shuffle.next(), loading);
    await this.put(this.front, source === 'folder' ? this.shuffle.next() : photo || null, loading);
  }

  private async put(target: St.Widget, path: string | null, loading: number): Promise<void> {
    const scale = scaleFactor();
    const thumbnail = path && await createThumbnail(Gio.File.new_for_path(path), { width: target.width / scale, height: target.height / scale, radius: this.corners, cover: true });
    if (loading !== this.loading) return;
    this.changedAt = Date.now();
    const old = target.get_first_child() as (Clutter.Actor & { content: Clutter.Content | null }) | null;
    if (target === this.front && this.back && old?.content) {
      this.back.destroy_all_children();
      this.back.add_child(new Clutter.Actor({ content: old.content, x_expand: true, y_expand: true }));
    }
    const picture = thumbnail ? new Clutter.Actor({ content: thumbnail.content, x_expand: true, y_expand: true })
      : target === this.front ? emptyState() : new Clutter.Actor();
    for (const leaving of target.get_children()) if (leaving !== old) leaving.destroy();
    target.insert_child_below(picture, null);
    target.remove_style_class_name('empty');
    if (!thumbnail) target.add_style_class_name('empty');
    if (old) animateActor(old, { opacity: 0, duration: stillMotion() ? 0 : Duration.slow, onComplete: () => old.destroy() });
  }
}

function create(context: WidgetContext, stacked: boolean): Clutter.Actor {
  const holder = new St.Widget({ layout_manager: new Clutter.FixedLayout(), width: context.width, height: context.height });
  const pictures = new Pictures(holder, context, stacked);
  holder.connect('destroy', () => pictures.stop());
  context.firstContent(follow(holder, context.pace, pictures.sources, () => pictures.advance()));
  return holder;
}

const defaults = { source: 'folder', folder: '', photo: '', every: '30' };

export const photo: WidgetKind = {
  id: 'photo',
  name: () => t('widgets-photo'),
  category: () => t('widgets-category-photos'),
  sizes: ['small', 'wide', 'tall', 'large', 'extra-wide', 'extra-large'],
  lockScreen: false,
  ground: 'picture',
  defaults,
  options: photoOptions,
  create: context => create(context, false),
};

export const photoStack: WidgetKind = {
  id: 'photo-stack',
  name: () => t('widgets-photo-stack'),
  category: () => t('widgets-category-photos'),
  sizes: ['small', 'wide', 'tall', 'large'],
  lockScreen: false,
  ground: 'picture',
  defaults,
  options: photoOptions,
  create: context => create(context, true),
};
