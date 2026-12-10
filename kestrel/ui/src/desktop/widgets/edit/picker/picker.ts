import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { blurSurface } from '../../../../appearance/glass/kestrelGlass.js';
import { blinkCaret } from '../../../../shared/input/caret.js';
import { t } from '../../../../shared/i18n/index.js';
import type { WidgetCatalog } from '../../catalog/catalog.js';
import { Pace } from '../../core/pace.js';
import { scaleFactor } from '../../core/sizes.js';
import type { Material, WidgetKind, WidgetSize } from '../../core/types.js';
import type { Rect } from '../../desktop/grid.js';
import { PickerDrag } from './drag.js';
import { Preview } from './preview.js';

export interface PickerHost {
  add(kind: string, size: WidgetSize): void;
  dropAt(kind: string, size: WidgetSize, x: number, y: number): void;
  showDrop(size: WidgetSize, x: number | null, y?: number): void;
}

const SHEET = { width: 1120, height: 360, side: 32, bottom: 28 };
const CORNERS = 30;

/** The sheet of widgets to add while customising the desktop, with every kind of widget by category, live in each of its sizes. */
export class Picker {
  readonly actor = new St.BoxLayout({ name: 'kestrel-widgets-picker', style_class: 'kestrel-glass kestrel-widgets-picker', reactive: true });
  private readonly search: St.Entry;
  private readonly categories = new St.BoxLayout({ style_class: 'kestrel-widgets-categories', orientation: Clutter.Orientation.VERTICAL });
  private readonly title = new St.Label({ style_class: 'kestrel-widgets-picker-title' });
  private readonly shelf = new St.BoxLayout({ style_class: 'kestrel-widgets-shelf', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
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

  place(area: Rect, material: Material): void {
    const scale = scaleFactor();
    const width = Math.min(SHEET.width * scale, area.width - 2 * SHEET.side * scale);
    const height = Math.min(SHEET.height * scale, area.height / 2);
    this.actor.set_size(width, height);
    this.actor.set_position(Math.round(area.x + (area.width - width) / 2), Math.round(area.y + area.height - height - SHEET.bottom * scale));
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
    for (const kind of shown) this.shelf.add_child(this.section(kind, shown.length > 1));
    if (!shown.length) this.shelf.add_child(new St.Label({ style_class: 'kestrel-widgets-picker-empty', text: t('widgets-search-nothing') }));
  }

  private section(kind: WidgetKind, named: boolean): Clutter.Actor {
    const box = new St.BoxLayout({ style_class: 'kestrel-widgets-section', orientation: Clutter.Orientation.VERTICAL });
    if (named) box.add_child(new St.Label({ style_class: 'kestrel-widgets-section-name', text: kind.name() }));
    const row = new St.BoxLayout({ style_class: 'kestrel-widgets-previews' });
    for (const size of kind.sizes) row.add_child(new Preview(kind, size, this.material, this.pace, this.drag).actor);
    box.add_child(row);
    return box;
  }
}
