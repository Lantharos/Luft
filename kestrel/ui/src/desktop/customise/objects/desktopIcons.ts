import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import type { DesktopIcons } from '../../icons/desktopIcons.js';
import { DESKTOP, settingsOf } from '../look/settings.js';
import { Choices, column, line, shape, Toggles } from '../pictures.js';
import { areaOf, type Editable, type Options, type Outline } from '../selection/selection.js';

type Size = 'small' | 'medium' | 'large';
type Arrangement = 'grid' | 'free';
type Sort = 'name' | 'kind' | 'modified';
type Place = 'home' | 'trash' | 'drives' | 'network';

const SIZES: [Size, number][] = [['small', 20], ['medium', 26], ['large', 34]];
const ARRANGEMENTS: [Arrangement, [number, number][]][] = [
  ['grid', [[6, 6], [6, 20], [6, 34], [20, 6], [20, 20]]],
  ['free', [[8, 8], [30, 14], [14, 30], [46, 28], [52, 8]]],
];
const NAMES: Record<Size | Arrangement | Place, string> = {
  small: 'customise-icons-small', medium: 'customise-icons-medium', large: 'customise-icons-large', grid: 'customise-icons-grid', free: 'customise-icons-free',
  home: 'customise-icons-home', trash: 'customise-icons-trash', drives: 'customise-icons-drives', network: 'customise-icons-network',
};
const SORT_NAMES: Record<Sort, string> = { name: 'customise-icons-by-name', kind: 'customise-icons-by-kind', modified: 'customise-icons-by-modified' };
const SORTS: [Sort, string][] = [['name', 'view-sort-ascending-symbolic'], ['kind', 'view-app-grid-symbolic'], ['modified', 'document-open-recent-symbolic']];
const PLACES: [Place, string][] = [['home', 'user-home'], ['trash', 'user-trash'], ['drives', 'drive-harddisk'], ['network', 'folder-remote']];
const RADIUS = 14;
const ICON = 'kestrel-desktop-icon';

function sizePicture(size: number): St.Widget {
  return new St.Bin({ style_class: 'kestrel-customise-icon-size', child: new St.Icon({ icon_name: 'folder', icon_size: size }) });
}

function arrangementPicture(spots: [number, number][]): St.Widget {
  const screen = new St.Widget({ style_class: 'kestrel-customise-mini-screen', width: 72, height: 46, layout_manager: new Clutter.FixedLayout() });
  for (const [x, y] of spots) screen.add_child(shape('kestrel-customise-mini-icon', x, y, 10, 10));
  return screen;
}

/** The icons on the desktop, scrolled over to make them larger or smaller, and picked as one to change how they're laid out and which places show. */
export class DesktopIconsEditable implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  private readonly settings = settingsOf(DESKTOP);

  constructor(private readonly icons: DesktopIcons) {}

  outlines(): Outline[] {
    const shown = this.icons.actor?.get_children().filter(icon => icon.mapped && (icon as St.Widget).has_style_class_name(ICON)) ?? [];
    return shown.map(icon => ({ of: icon, radius: RADIUS }));
  }

  hit(x: number, y: number): boolean {
    return this.outlines().map(areaOf).some(area => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height);
  }

  scroll(step: 1 | -1): void {
    const at = SIZES.findIndex(([size]) => size === this.settings.get_string('size'));
    this.settings.set_string('size', SIZES[Math.max(0, Math.min(SIZES.length - 1, at + step))][0]);
  }

  options(): Options {
    const sizes = new Choices<Size>(SIZES.map(([size, pixels]) => [size, sizePicture(pixels), t(NAMES[size])]), size => this.settings.set_string('size', size));
    const arrangements = new Choices<Arrangement>(ARRANGEMENTS.map(([arrangement, spots]) => [arrangement, arrangementPicture(spots), t(NAMES[arrangement])]),
      arrangement => this.settings.set_string('arrangement', arrangement));
    const sorts = new Choices<Sort>(SORTS.map(([sort, icon]) => [sort, new St.Icon({ style_class: 'kestrel-customise-glyph', icon_name: icon, icon_size: 16 }), t(SORT_NAMES[sort])]),
      sort => this.settings.set_string('sort', sort));
    const places = new Toggles<Place>(PLACES.map(([place, icon]) => [place, new St.Icon({ icon_name: icon, icon_size: 28 }), t(NAMES[place])]),
      place => this.settings.set_boolean(place, !this.settings.get_boolean(place)));
    const sync = () => {
      sizes.sync(this.settings.get_string('size') as Size);
      arrangements.sync(this.settings.get_string('arrangement') as Arrangement);
      sorts.sync(this.settings.get_string('sort') as Sort);
      sorts.actor.visible = this.settings.get_string('arrangement') === 'grid';
      places.sync(place => this.settings.get_boolean(place));
    };
    sync();
    return { actor: column(line(sizes.actor, arrangements.actor), line(places.actor, sorts.actor)), sync };
  }
}
