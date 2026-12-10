import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { blurSurface } from '../../../../appearance/glass/kestrelGlass.js';
import { blinkCaret } from '../../../../shared/input/caret.js';
import { t } from '../../../../shared/i18n/index.js';
import type { WidgetCatalog } from '../../catalog/catalog.js';
import { Pace } from '../../core/pace.js';
import { pixelsOf, scaleFactor } from '../../core/sizes.js';
import type { WidgetKind, WidgetSize } from '../../core/types.js';
import type { Rect } from '../../desktop/grid.js';
import { PickerDrag } from './drag.js';
import { Preview } from './preview.js';

export interface PickerHost {
  add(kind: string, size: WidgetSize): void;
  /** Drops a widget centred on where the pointer let go. */
  dropAt(kind: string, size: WidgetSize, x: number, y: number): void;
  showDrop(size: WidgetSize, x: number | null, y?: number): void;
}

const SHEET = { width: 760, height: 440, gap: 14 };
const CORNERS = 30;
const smallest = (kind: WidgetKind): WidgetSize =>
  kind.sizes.reduce((least, size) => pixelsOf(size).width * pixelsOf(size).height < pixelsOf(least).width * pixelsOf(least).height ? size : least);
const SPACING = 18;

/**
 * The library of widgets to add while customising the desktop: every kind once, live at its smallest size, by category.
 * Widgets are made bigger on the desktop afterwards.
 */
export class Picker {
  readonly actor = new St.BoxLayout({ name: 'kestrel-widgets-picker', style_class: 'kestrel-glass kestrel-widgets-picker', orientation: Clutter.Orientation.VERTICAL, reactive: true });
  private readonly search: St.Entry;
  private readonly list = new St.BoxLayout({ style_class: 'kestrel-widgets-shelf', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  private readonly pace = new Pace();
  private readonly drag: PickerDrag;
  private readonly unwatch: () => void;

  constructor(private readonly catalog: WidgetCatalog, host: PickerHost) {
    blurSurface(this.actor, CORNERS);
    this.search = new St.Entry({ style_class: 'kestrel-search kestrel-widgets-search', hint_text: t('widgets-search'), can_focus: true,
      primary_icon: new St.Icon({ icon_name: 'edit-find-symbolic', icon_size: 15 }) });
    blinkCaret(this.search);
    this.search.clutter_text.connect('text-changed', () => this.fill());
    this.actor.add_child(this.search);
    this.actor.add_child(new St.ScrollView({ child: this.list, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC,
      overlay_scrollbars: true, x_expand: true, y_expand: true }));
    this.drag = new PickerDrag(this.actor, host);
    this.pace.set(true, false);
    this.unwatch = catalog.watch(() => this.fill());
    this.actor.connect('destroy', () => {
      this.pace.set(false, false);
      this.unwatch();
    });
    this.fill();
  }

  focus(): void {
    this.search.grab_key_focus();
  }

  /** Opens beside `anchor` on whichever side has room, within `area`. */
  place(area: Rect, anchor: Rect): void {
    const scale = scaleFactor();
    const gap = SHEET.gap * scale;
    const width = Math.min(SHEET.width * scale, area.width);
    const height = Math.min(SHEET.height * scale, area.height);
    const within = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
    const top = within(anchor.y, area.y, area.y + area.height - height);
    const left = within(anchor.x, area.x, area.x + area.width - width);
    const sides: [number, number, boolean][] = [
      [anchor.x + anchor.width + gap, top, anchor.x + anchor.width + gap + width <= area.x + area.width],
      [anchor.x - gap - width, top, anchor.x - gap - width >= area.x],
      [left, anchor.y + anchor.height + gap, anchor.y + anchor.height + gap + height <= area.y + area.height],
      [left, anchor.y - gap - height, anchor.y - gap - height >= area.y],
    ];
    const [x, y] = sides.find(([, , fits]) => fits) ?? [left, top];
    this.actor.set_size(width, height);
    this.actor.set_position(Math.round(x), Math.round(y));
  }

  private get kinds(): WidgetKind[] {
    return this.catalog.all;
  }

  private fill(): void {
    const query = this.search.text.trim().toLocaleLowerCase();
    const shown = this.kinds.filter(kind => `${kind.name()} ${kind.category()}`.toLocaleLowerCase().includes(query));
    this.list.destroy_all_children();
    for (const category of new Set(shown.map(kind => kind.category()))) {
      this.list.add_child(new St.Label({ style_class: 'kestrel-widgets-picker-title', text: category }));
      const shelf = new St.Widget({ style_class: 'kestrel-widgets-shelf-row',
        layout_manager: new Clutter.FlowLayout({ column_spacing: SPACING * scaleFactor(), row_spacing: SPACING * scaleFactor(), snap_to_grid: false }) });
      for (const kind of shown.filter(kind => kind.category() === category)) shelf.add_child(new Preview(kind, smallest(kind), this.pace, this.drag).actor);
      this.list.add_child(shelf);
    }
    if (!shown.length) this.list.add_child(new St.Label({ style_class: 'kestrel-widgets-picker-empty', text: t('widgets-search-nothing') }));
  }
}
