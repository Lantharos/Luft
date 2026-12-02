import St from 'gi://St';

import { Pace, pixelsOf, renderWidget, widgetCatalog, type WidgetKind } from '../../desktop/widgets/index.js';

const SHRINK = 0.62;
const MOST = 4;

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

export class LockWidgets {
  readonly actor = new St.BoxLayout({ name: 'kestrel-lock-widgets', style_class: 'kestrel-lock-widgets' });
  private readonly pace = new Pace();
  private shown = '';
  private ids: readonly string[] = [];

  constructor() {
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
  }
}
