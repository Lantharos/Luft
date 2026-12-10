import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';

import { t } from '../../shared/i18n/index.js';
import { connectorOf } from '../../shared/display/connector.js';
import { rightToLeft } from '../../shared/layout/edge.js';
import type { ContextMenus, MenuEntry } from '../menus/contextMenus.js';
import type { Monitor } from '../panel/panel.js';
import { contrast, type Rgb } from '../../appearance/color.js';
import { wallpaperFloor } from '../wallpaper/floor.js';
import { stackOverWallpaper } from '../wallpaper/overWallpaper.js';
import { offerFiles, offeredFiles, offersFiles } from './actions/clipboard.js';
import { confirmEmptyTrash } from './actions/confirm.js';
import { dropIn, duplicate, emptyTrash, moveToTrash, naturalTransfer, newFolder, rename, transfer, type Transfer } from './actions/files.js';
import { backgroundMenu, itemMenu, type MenuActions } from './actions/menus.js';
import { decoded } from './view/artwork.js';
import { eject, open, openWith, reportFailure } from './actions/open.js';
import { scaleFactor } from '../widgets/core/sizes.js';
import { boardsFor } from '../widgets/desktop/arrange.js';
import { arrangeFree, arrangeGrid, areaAt, ONE_CELL, placedRect, settle, type Layout, type Rect, type Spot } from './model/placement.js';
import { Places, type Display } from './model/places.js';
import type { Arrangement, DesktopPreferences, PreferenceKey, Sort } from './preferences.js';
import { DesktopEntries } from './sources/entries.js';
import { fileId, type Entry } from './sources/entry.js';
import { TRASH } from './sources/places.js';
import { DesktopDrag, type DropHost } from './view/drag.js';
import { DesktopLayer, type LayerHost } from './view/layer.js';

const DARK_INK: Rgb = [27, 27, 31];
const LIGHT_INK: Rgb = [255, 255, 255];

export interface DesktopIconsHost {
  readonly menus: ContextMenus;
  readonly desktopLayer: Clutter.Actor;
  desktopMenu(): MenuEntry[];
  customise(): boolean;
  monitors(): Monitor[];
  primaryIndex(): number;
  workArea(index: number): Rect;
  /** Where widgets are, for icons to keep clear of. */
  blocked(): readonly Rect[];
}

export class ShownDesktop implements LayerHost, DropHost, MenuActions {
  private readonly places: Places;
  private readonly layer: DesktopLayer;
  private readonly drag: DesktopDrag;
  private readonly entries: DesktopEntries;
  private readonly unstack: () => void;
  private readonly workAreas: number;
  private readonly unwatchWallpaper: () => void;
  private byId = new Map<string, Entry>();
  private renameWhenShown: string | null = null;
  private menuPoint: [number, number] = [0, 0];

  constructor(private readonly host: DesktopIconsHost, private readonly preferences: DesktopPreferences) {
    this.places = new Places(preferences.settings);
    this.layer = new DesktopLayer(this, icon => this.drag.attach(icon));
    this.drag = new DesktopDrag(this.layer, this);
    this.unstack = stackOverWallpaper(this.layer.actor, host.desktopLayer);
    host.menus.bind(this.layer.actor, () => this.menu(), () => !this.selected.length && host.customise());
    this.workAreas = global.display.connect('workareas-changed', () => this.render());
    this.unwatchWallpaper = wallpaperFloor.watch(() => this.paintInk());
    this.entries = new DesktopEntries(preferences, () => this.render());
    this.monitorsChanged();
  }

  get actor(): Clutter.Actor {
    return this.layer.actor;
  }

  /** Settles once the desktop shows its icons with their pictures. */
  get ready(): Promise<void> {
    return this.entries.ready.then(decoded);
  }

  get arrangement(): Arrangement {
    return this.preferences.arrangement;
  }

  set arrangement(value: Arrangement) {
    if (value === 'free' && this.preferences.arrangement === 'grid')
      this.places.remember(this.displays(), new Map(this.layer.ids.map(id => [id, this.layer.spotOf(id)])), new Set(this.byId.keys()));
    this.preferences.arrangement = value;
  }

  get sort(): Sort {
    return this.preferences.sort;
  }

  set sort(value: Sort) {
    this.preferences.sort = value;
  }

  setVisible(visible: boolean): void {
    this.layer.actor.visible = visible;
  }

  preferenceChanged(key: PreferenceKey): void {
    if (key === 'sort') this.places.forget();
    if (key === 'home' || key === 'trash' || key === 'drives' || key === 'network' || key === 'sort') this.entries.sync();
    else this.render();
  }

  monitorsChanged(): void {
    const { width, height } = global.stage;
    this.layer.resize(width, height);
    this.render();
  }

  private monitors(): Monitor[] {
    const primary = this.host.primaryIndex();
    return [...this.host.monitors()].sort((a, b) => Number(b.index === primary) - Number(a.index === primary) || a.index - b.index);
  }

  private displays(): Display[] {
    return this.monitors().map(monitor => ({ connector: connectorOf(monitor.index), width: monitor.width, height: monitor.height }));
  }

  private layout(): Layout {
    const boards = boardsFor(this.host.monitors(), this.host.primaryIndex(), index => this.host.workArea(index), scaleFactor(), rightToLeft());
    const side = boards[0].iconCell;
    return {
      areas: boards.map(board => board.area), frames: boards.map(board => board.iconFrame()),
      cell: { width: side, height: side }, rightToLeft: rightToLeft(), blocked: this.host.blocked(),
    };
  }

  render(): void {
    if (!this.host.monitors().length || !this.entries.folder.loaded) return;
    const list = this.entries.list();
    this.byId = new Map(list.map(entry => [entry.id, entry]));
    const layout = this.layout();
    const displays = this.displays();
    const saved = this.places.saved(displays);
    const spots = this.preferences.arrangement === 'grid' ? arrangeGrid(layout, list, saved) : arrangeFree(layout, list, saved);
    const fresh = list.filter(entry => !saved.has(entry.id));
    if (fresh.length) this.places.remember(displays, new Map(fresh.map(entry => [entry.id, spots.get(entry.id)!])), new Set(this.byId.keys()));
    this.layer.show(list, spots, layout, this.preferences.iconSize * scaleFactor());
    this.paintInk();
    const renaming = this.renameWhenShown && this.byId.get(this.renameWhenShown);
    if (renaming) {
      this.renameWhenShown = null;
      this.layer.selection.only(renaming.id);
      this.rename(renaming);
    }
  }

  private paintInk(): void {
    const monitors = this.host.monitors();
    this.layer.paintInk(({ x, y, width, height }) => {
      const monitor = monitors.find(screen => x >= screen.x && x < screen.x + screen.width && y >= screen.y && y < screen.y + screen.height) ?? monitors[0];
      const fraction = (value: number, start: number, length: number) => (value - start) / length;
      const { extremes: [darkest, lightest] } = wallpaperFloor.within(fraction(x, monitor.x, monitor.width), fraction(y + height * 0.6, monitor.y, monitor.height),
        fraction(x + width, monitor.x, monitor.width), fraction(y + height, monitor.y, monitor.height));
      return !!darkest && contrast(DARK_INK, darkest) > contrast(LIGHT_INK, lightest);
    });
  }

  private entriesOf(ids: readonly string[]): Entry[] {
    return ids.flatMap(id => this.byId.get(id) ?? []);
  }

  private get selected(): Entry[] {
    return this.entriesOf(this.layer.selection.all);
  }

  private filesOf(entries: readonly Entry[]): Gio.File[] {
    return entries.flatMap(entry => entry.editable && entry.file ? [entry.file] : []);
  }

  private menu(): MenuEntry[] {
    const [x, y] = global.get_pointer();
    this.menuPoint = [x, y];
    const selected = this.selected;
    return selected.length ? itemMenu(selected, this) : backgroundMenu(this, this.host.desktopMenu());
  }

  private placeAt(ids: readonly string[], x: number, y: number): void {
    const layout = this.layer.currentLayout;
    const area = areaAt(layout, x, y);
    const bounds = layout.areas[area];
    const wanted: Spot = { area, x: x - bounds.x - layout.cell.width / 2, y: y - bounds.y - layout.cell.height / 3 };
    this.land(new Map(ids.map(id => [id, wanted])), new Set([...this.byId.keys(), ...ids]));
  }

  /** Puts each item as close to where it is wanted as the arrangement allows, and remembers it there. */
  private land(wanted: ReadonlyMap<string, Spot>, present: ReadonlySet<string>): void {
    const layout = this.layer.currentLayout;
    const spanOf = (id: string) => this.byId.get(id)?.span ?? ONE_CELL;
    const staying = this.layer.ids.filter(id => !wanted.has(id));
    if (this.preferences.arrangement === 'grid') {
      const saved = new Map([...staying.map(id => [id, this.layer.spotOf(id)] as const), ...wanted]);
      const items = [...staying, ...wanted.keys()].map(id => ({ id, span: spanOf(id) }));
      this.places.remember(this.displays(), arrangeGrid(layout, items, saved), present);
      return;
    }
    const taken = [...layout.blocked, ...staying.map(id => this.layer.rectOf(id))];
    const moved = new Map<string, Spot>();
    for (const [id, spot] of wanted) {
      const fitted = settle(layout, spot, spanOf(id), taken);
      moved.set(id, fitted);
      taken.push(placedRect(layout, fitted, spanOf(id)));
    }
    this.places.remember(this.displays(), moved, present);
  }

  pressed(): void {
    if (global.display.focus_window) global.display.unset_input_focus(global.get_current_time());
  }

  key(symbol: number, control: boolean): boolean {
    const selected = this.selected;
    if (symbol === Clutter.KEY_F2 && selected.length === 1 && selected[0].editable) this.rename(selected[0]);
    else if (symbol === Clutter.KEY_Delete && selected.length) this.trash(selected);
    else if (control && (symbol === Clutter.KEY_c || symbol === Clutter.KEY_C) && selected.length) this.copy(selected);
    else if (control && (symbol === Clutter.KEY_x || symbol === Clutter.KEY_X) && selected.length) this.cut(selected);
    else if (control && (symbol === Clutter.KEY_v || symbol === Clutter.KEY_V)) this.paste();
    else return false;
    return true;
  }

  activate(ids: string[]): void {
    open(this.entriesOf(ids));
  }

  open(entries: Entry[]): void {
    open(entries);
  }

  openWith(app: Gio.AppInfo, entries: Entry[]): void {
    openWith(app, entries);
  }

  cut(entries: Entry[]): void {
    offerFiles(this.filesOf(entries), true);
  }

  copy(entries: Entry[]): void {
    offerFiles(this.filesOf(entries), false);
  }

  duplicate(entries: Entry[]): void {
    duplicate(this.filesOf(entries)).catch(reportFailure(t('desktop-icons-copy-failed')));
  }

  rename(entry: Entry): void {
    const icon = this.layer.icon(entry.id);
    icon?.rename(name => {
      if (!name) return;
      rename(entry.file!, `${name}${entry.lockedSuffix ?? ''}`).then(renamed => {
        this.places.rename(entry.id, fileId(renamed.get_basename()!));
        this.render();
      }).catch(reportFailure(t('desktop-icons-rename-failed', { name: entry.name })));
    });
  }

  trash(entries: Entry[]): void {
    moveToTrash(this.filesOf(entries)).catch(reportFailure(t('desktop-icons-trash-failed')));
  }

  eject(entry: Entry): void {
    eject(entry);
  }

  trashItems(): number {
    return this.entries.trash?.items ?? 0;
  }

  emptyTrash(): void {
    const trash = this.entries.trash;
    if (trash) confirmEmptyTrash(trash.items, () => emptyTrash(trash.file).catch(reportFailure(t('desktop-icons-trash-failed'))));
  }

  newFolder(): void {
    const [x, y] = this.menuPoint;
    newFolder(this.entries.folder.folder).then(folder => {
      const id = fileId(folder.get_basename()!);
      this.placeAt([id], x, y);
      this.renameWhenShown = id;
      if (this.byId.has(id)) this.render();
    }).catch(reportFailure(t('desktop-icons-new-folder-failed')));
  }

  canPaste(): boolean {
    return offersFiles();
  }

  paste(): void {
    const [x, y] = this.menuPoint;
    offeredFiles().then(offered => offered && this.bring(offered.files, offered.cut ? 'move' : 'copy', x, y))
      .catch(reportFailure(t('desktop-icons-copy-failed')));
  }

  private async bring(files: Gio.File[], how: Transfer | null, x: number, y: number): Promise<void> {
    const folder = this.entries.folder.folder;
    const placed = how ? await transfer(files, folder, how) : await dropIn(files, folder);
    this.placeAt(placed.map(file => fileId(file.get_basename()!)), x, y);
  }

  settings(): void {
    this.host.menus.settings('appearance/desktop');
  }

  receives(entry: Entry): boolean {
    return entry.folder;
  }

  dropOnto(entry: Entry, files: Gio.File[], copy: boolean): void {
    const failed = reportFailure(t('desktop-icons-copy-failed'));
    if (entry.id === TRASH) {
      moveToTrash(files).catch(failed);
      return;
    }
    const folder = entry.file!;
    (copy ? Promise.resolve('copy' as const) : naturalTransfer(files, folder)).then(how => transfer(files, folder, how)).catch(failed);
  }

  moved(ids: string[], dx: number, dy: number): void {
    const layout = this.layer.currentLayout;
    const wanted = new Map<string, Spot>();
    for (const id of ids) {
      const rect = this.layer.rectOf(id);
      const [x, y] = [rect.x + dx, rect.y + dy];
      const area = areaAt(layout, x + rect.width / 2, y + rect.height / 2);
      const bounds = layout.areas[area];
      wanted.set(id, { area, x: x - bounds.x, y: y - bounds.y });
    }
    this.land(wanted, new Set(this.byId.keys()));
    this.render();
  }

  droppedFiles(files: Gio.File[], target: Entry | null, x: number, y: number): void {
    if (target) this.dropOnto(target, files, false);
    else this.bring(files, null, x, y).catch(reportFailure(t('desktop-icons-copy-failed')));
  }

  destroy(): void {
    global.display.disconnect(this.workAreas);
    this.unwatchWallpaper();
    this.entries.destroy();
    this.unstack();
    this.layer.destroy();
  }
}
