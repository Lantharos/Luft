import Gio from 'gi://Gio';

import { type FileActionShape, fileActions } from '../../../extensions/fileActions/actions.js';
import { t } from '../../../shared/i18n/index.js';
import type { MenuEntry } from '../../menus/contextMenus.js';
import type { Arrangement, Sort } from '../preferences.js';
import type { Entry } from '../sources/entry.js';
import { TRASH } from '../sources/places.js';
import { appsFor, ejectable } from './open.js';

export interface MenuActions {
  open(entries: Entry[]): void;
  openWith(app: Gio.AppInfo, entries: Entry[]): void;
  cut(entries: Entry[]): void;
  copy(entries: Entry[]): void;
  duplicate(entries: Entry[]): void;
  rename(entry: Entry): void;
  trash(entries: Entry[]): void;
  eject(entry: Entry): void;
  emptyTrash(): void;
  newFolder(): void;
  paste(): void;
  canPaste(): boolean;
  trashItems(): number;
  arrangement: Arrangement;
  sort: Sort;
  settings(): void;
}

const ICONS = {
  open: 'document-open-symbolic', cut: 'edit-cut-symbolic', copy: 'edit-copy-symbolic', duplicate: 'edit-copy-symbolic', rename: 'document-edit-symbolic',
  trash: 'user-trash-symbolic', eject: 'media-eject-symbolic', folder: 'folder-new-symbolic', paste: 'edit-paste-symbolic',
};
const icon = (name: string) => new Gio.ThemedIcon({ name });
const SORTS: [Sort, string][] = [['name', 'desktop-icons-sort-name'], ['kind', 'desktop-icons-sort-kind'], ['modified', 'desktop-icons-sort-modified']];
const ARRANGEMENTS: [Arrangement, string][] = [['grid', 'desktop-icons-arrange-grid'], ['free', 'desktop-icons-arrange-free']];

function extensionOf(entry: Entry): string {
  const dot = entry.name.lastIndexOf('.');
  return dot > 0 ? entry.name.slice(dot + 1).toLowerCase() : '';
}

function takes(shape: FileActionShape, entry: Entry): boolean {
  if (entry.tone === 'folder') return shape.kind !== 'files';
  if (shape.kind === 'folders') return false;
  if (!shape.types.length && !shape.extensions.length) return true;
  const group = `${entry.contentType.slice(0, entry.contentType.indexOf('/'))}/*`;
  return shape.types.some(type => type === entry.contentType || type === group) || shape.extensions.some(extension => extension.toLowerCase() === extensionOf(entry));
}

function extensionEntries(entries: Entry[]): MenuEntry[] {
  const paths = entries.map(entry => entry.file!.get_path()!);
  return fileActions.items.flatMap((action): MenuEntry[] => {
    const shape = action.shape();
    if (!shape || (!shape.multiple && entries.length > 1) || !entries.every(entry => takes(shape, entry))) return [];
    const shown = shape.icon ? Gio.File.new_for_path(shape.icon) : null;
    const menuIcon = shown ? new Gio.FileIcon({ file: shown }) : null;
    if (!shape.items) return [{ label: shape.label, icon: menuIcon, run: () => action.activate(paths, '') }];
    const choices = shape.items;
    return [{
      label: shape.label, icon: menuIcon, children: async () => {
        action.opened();
        return choices.map(choice => choice.separator ? 'separator' as const : { label: choice.label, enabled: !choice.disabled, run: () => action.activate(paths, choice.key) });
      },
    }];
  });
}

export function itemMenu(entries: Entry[], actions: MenuActions): MenuEntry[] {
  const files = entries.every(entry => entry.editable);
  const [only] = entries;
  const plain = files && entries.every(entry => !entry.folder);
  const apps = plain ? appsFor(entries) : [];
  const menu: MenuEntry[] = [{ label: t('desktop-icons-open'), icon: icon(ICONS.open), run: () => actions.open(entries) }];
  if (apps.length) menu.push({ label: t('desktop-icons-open-with'), children: apps.map(app => ({ label: app.get_name(), icon: app.get_icon(), run: () => actions.openWith(app, entries) })) });
  if (files) {
    menu.push('separator',
      { label: t('desktop-icons-cut'), icon: icon(ICONS.cut), run: () => actions.cut(entries) },
      { label: t('desktop-icons-copy'), icon: icon(ICONS.copy), run: () => actions.copy(entries) },
      { label: t('desktop-icons-duplicate'), icon: icon(ICONS.duplicate), run: () => actions.duplicate(entries) });
    if (entries.length === 1) menu.push({ label: t('desktop-icons-rename'), icon: icon(ICONS.rename), run: () => actions.rename(only) });
    const added = extensionEntries(entries);
    if (added.length) menu.push('separator', ...added);
  }
  if (entries.length === 1 && only.storage && ejectable(only.storage))
    menu.push('separator', { label: t(only.storage.volume?.get_drive()?.can_eject() ? 'desktop-icons-eject' : 'desktop-icons-unmount'), icon: icon(ICONS.eject), run: () => actions.eject(only) });
  if (entries.length === 1 && only.id === TRASH)
    menu.push('separator', { label: t('desktop-icons-empty-trash'), enabled: actions.trashItems() > 0, run: () => actions.emptyTrash() });
  if (files) menu.push('separator', { label: t('desktop-icons-move-to-trash'), icon: icon(ICONS.trash), run: () => actions.trash(entries) });
  return menu;
}

export function backgroundMenu(actions: MenuActions, desktop: MenuEntry[]): MenuEntry[] {
  const arrange: MenuEntry = {
    label: t('desktop-icons-arrange'),
    children: ARRANGEMENTS.map(([value, label]) => ({ label: t(label), checked: actions.arrangement === value, run: () => { actions.arrangement = value; } })),
  };
  const sort: MenuEntry = {
    label: t('desktop-icons-sort'),
    children: SORTS.map(([value, label]) => ({ label: t(label), checked: actions.sort === value, run: () => { actions.sort = value; } })),
  };
  return [
    { label: t('desktop-icons-new-folder'), icon: icon(ICONS.folder), run: () => actions.newFolder() },
    { label: t('desktop-icons-paste'), icon: icon(ICONS.paste), enabled: actions.canPaste(), run: () => actions.paste() },
    'separator',
    arrange,
    ...actions.arrangement === 'grid' ? [sort] : [],
    { label: t('desktop-icons-settings'), run: () => actions.settings() },
    'separator',
    ...desktop,
  ];
}
