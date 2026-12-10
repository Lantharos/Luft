import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../shared/i18n/index.js';
import { Pace, pixelsOf, renderWidget, widgetCatalog, type WidgetKind } from '../../desktop/widgets/index.js';

const SHRINK = 0.62;
const MOST = 4;
const GAP = 12;

export const lockKinds = (): WidgetKind[] => widgetCatalog.forLockScreen;

export function lockKindsOf(ids: readonly string[]): WidgetKind[] {
  const kinds = lockKinds();
  return ids.flatMap(id => kinds.filter(kind => kind.id === id)).slice(0, MOST);
}

export const roomFor = (ids: readonly string[]): boolean => lockKindsOf(ids).length < MOST;

export function lockWidget(kind: WidgetKind, pace: Pace, preview = false): St.Widget {
  const size = kind.sizes[0];
  const { width, height } = pixelsOf(size);
  const rendered = renderWidget(kind, { size, material: 'glass', options: {}, pace, preview });
  rendered.actor.set_scale(SHRINK, SHRINK);
  const [shownWidth, shownHeight] = [Math.round(width * SHRINK), Math.round(height * SHRINK)];
  const tile = new St.Widget({ width: shownWidth, height: shownHeight });
  tile.add_child(rendered.actor);
  tile.add_child(new St.Widget({ width: shownWidth, height: shownHeight, reactive: true }));
  return tile;
}

/** Where another widget can go on the lock screen, while it's being edited. */
function addTile(alone: boolean): St.Widget {
  const { width, height } = pixelsOf('small');
  const side = Math.round(width * SHRINK);
  const tile = new St.BoxLayout({ style_class: 'kestrel-lock-add-widget', height: Math.round(height * SHRINK),
    width: alone ? 2 * side + GAP * St.ThemeContext.get_for_stage(global.stage).scale_factor : side });
  const content = new St.BoxLayout({ style_class: 'kestrel-lock-add-widget-content', x_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  content.add_child(new St.Icon({ icon_name: 'list-add-symbolic', style_class: 'kestrel-lock-add-widget-icon', y_align: Clutter.ActorAlign.CENTER }));
  if (alone) content.add_child(new St.Label({ text: t('lock-editor-add-widgets'), y_align: Clutter.ActorAlign.CENTER }));
  tile.add_child(content);
  return tile;
}

export class LockWidgets {
  readonly actor = new St.BoxLayout({ name: 'kestrel-lock-widgets', style_class: 'kestrel-lock-widgets' });
  private readonly pace = new Pace();
  private shown: string | null = null;
  private ids: readonly string[] = [];

  constructor(private readonly editing = false) {
    this.actor.connect('notify::mapped', () => this.pace.set(this.actor.mapped, false));
    const unwatch = widgetCatalog.watch(() => this.build());
    this.actor.connect('destroy', () => unwatch());
  }

  show(ids: readonly string[]): void {
    this.ids = ids;
    this.build();
  }

  private build(): void {
    const kinds = lockKindsOf(this.ids);
    const shown = kinds.map(kind => kind.id).join(' ');
    if (shown === this.shown) return;
    this.shown = shown;
    this.actor.destroy_all_children();
    for (const kind of kinds) this.actor.add_child(lockWidget(kind, this.pace));
    if (this.editing && kinds.length < MOST) this.actor.add_child(addTile(!kinds.length));
  }
}
