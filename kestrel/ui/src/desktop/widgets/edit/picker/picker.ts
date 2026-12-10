import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { blurSurface } from '../../../../appearance/glass/kestrelGlass.js';
import { blinkCaret } from '../../../../shared/input/caret.js';
import { t } from '../../../../shared/i18n/index.js';
import type { WidgetCatalog } from '../../catalog/catalog.js';
import { Pace } from '../../core/pace.js';
import { pixelsOf, scaleFactor } from '../../core/sizes.js';
import type { Material, WidgetKind, WidgetSize } from '../../core/types.js';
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
  readonly actor = new St.BoxLayout({ name: 'kestrel-widgets-picker', style_class: 'kestrel-glass kestrel-widgets-picker', reactive: true });
  private readonly search: St.Entry;
  private readonly categories = new St.BoxLayout({ style_class: 'kestrel-widgets-categories', orientation: Clutter.Orientation.VERTICAL });
  private readonly title = new St.Label({ style_class: 'kestrel-widgets-picker-title' });
  private readonly shelf = new St.Viewport({ style_class: 'kestrel-widgets-shelf', x_expand: true,
    layout_manager: new Clutter.FlowLayout({ column_spacing: SPACING * scaleFactor(), row_spacing: SPACING * scaleFactor(), snap_to_grid: false }) });
  private readonly pace = new Pace();
  private readonly drag: PickerDrag;
  private category = '';
  private material: Material;
  private readonly unwatch: () => void;

  constructor(private readonly catalog: WidgetCatalog, material: Material, look: Clutter.Actor, host: PickerHost) {
    this.material = material;
    blurSurface(this.actor, CORNERS);
    this.search = new St.Entry({ style_class: 'kestrel-search kestrel-widgets-search', hint_text: t('widgets-search'), can_focus: true, x_expand: true,
      primary_icon: new St.Icon({ icon_name: 'edit-find-symbolic', icon_size: 15 }) });
    blinkCaret(this.search);
    this.search.clutter_text.connect('text-changed', () => this.fill());
    const side = new St.BoxLayout({ style_class: 'kestrel-widgets-picker-side', orientation: Clutter.Orientation.VERTICAL });
    side.add_child(this.search);
    side.add_child(new St.ScrollView({ child: this.categories, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, y_expand: true }));
    side.add_child(look);
    const main = new St.BoxLayout({ style_class: 'kestrel-widgets-picker-main', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
    main.add_child(this.title);
    main.add_child(new St.ScrollView({ child: this.shelf, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, x_expand: true, y_expand: true }));
    this.actor.add_child(side);
    this.actor.add_child(main);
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
  place(area: Rect, anchor: Rect, material: Material): void {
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
    if (material === this.material) return;
    this.material = material;
    this.fill();
  }

  private get kinds(): WidgetKind[] {
    return this.catalog.all;
  }

  private fill(): void {
    const names = [...new Set(this.kinds.map(kind => kind.category()))];
    if (!names.includes(this.category)) this.category = names[0] ?? '';
    const query = this.search.text.trim().toLocaleLowerCase();
    this.categories.destroy_all_children();
    for (const name of names) {
      const button = new St.Button({ style_class: 'kestrel-widgets-category', child: new St.Label({ text: name, x_expand: true, x_align: Clutter.ActorAlign.START }),
        accessible_name: name, can_focus: true, x_expand: true, checked: !query && name === this.category });
      button.connect('clicked', () => {
        this.category = name;
        this.search.text = '';
        this.fill();
      });
      this.categories.add_child(button);
    }
    const shown = query
      ? this.kinds.filter(kind => `${kind.name()} ${kind.category()}`.toLocaleLowerCase().includes(query))
      : this.kinds.filter(kind => kind.category() === this.category);
    this.title.text = query ? '' : this.category;
    this.title.visible = !query;
    this.shelf.destroy_all_children();
    for (const kind of shown) this.shelf.add_child(new Preview(kind, smallest(kind), this.material, this.pace, this.drag).actor);
    if (!shown.length) this.shelf.add_child(new St.Label({ style_class: 'kestrel-widgets-picker-empty', text: t('widgets-search-nothing') }));
  }
}
