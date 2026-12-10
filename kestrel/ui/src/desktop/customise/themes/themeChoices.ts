import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { namedChoice, Picture } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { isDark } from '../../../shared/display/scheme.js';
import { t } from '../../../shared/i18n/index.js';
import { column, line } from '../pictures.js';
import type { Options } from '../selection/selection.js';
import { thumbnailOf } from '../wallpapers.js';
import { EXTENSION, exportTheme, installTheme } from './archive.js';
import { Unreadable } from './tar.js';
import { NameTheme } from './nameTheme.js';
import { allThemes, applyTheme, deleteTheme, duplicateTheme, pictureOf, renameTheme, saveTheme, updateTheme, wornTheme, type Theme } from './store.js';

const TILE = { width: 96, height: 60, radius: 10, cover: true };

/** Asks for a file out of the way of the editor, or nothing once customising has ended meanwhile. */
export type AskFile = (method: 'OpenFile' | 'SaveFile', title: string, options: Record<string, GLib.Variant>) => Promise<string | null>;

function action(label: string, pressed: () => void): St.Button {
  const button = new St.Button({ style_class: 'kestrel-customise-more kestrel-customise-reset', label, can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  button.connect('clicked', pressed);
  return button;
}

const filters = () => ({ filters: new GLib.Variant('a(sa(us))', [[t('customise-theme-files'), [[0, `*.${EXTENSION}`]]]]) });

/** Every theme to put on at once, keeping how everything looks now as a theme, and looking after the theme that's on. */
export class ThemeChoices implements Options {
  readonly actor = new St.Bin({ style_class: 'kestrel-customise-themes' });
  private readonly row = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
  private readonly actions = line();
  private readonly body = column(this.row, this.actions);
  private readonly tiles = new Map<string, St.Button>();
  private listed: Theme[] = [];
  private shownActions = '';
  private deleting = false;

  constructor(private readonly ask: AskFile) {
    this.list();
  }

  private list(): void {
    this.actor.set_child(this.body);
    this.listed = allThemes();
    this.row.destroy_all_children();
    this.tiles.clear();
    for (const theme of this.listed) {
      const picture = new Picture(TILE);
      const uri = pictureOf(theme, isDark());
      if (uri) void thumbnailOf(Gio.File.new_for_uri(uri), TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
      const tile = namedChoice(picture.actor, theme.name);
      tile.connect('clicked', () => applyTheme(theme));
      this.tiles.set(theme.id, tile);
      this.row.add_child(tile);
    }
    this.row.add_child(this.extra('list-add-symbolic', t('customise-save-theme'), () => this.name('', t('customise-save'), name => saveTheme(name))));
    this.row.add_child(this.extra('document-open-symbolic', t('customise-theme-import'), () => void this.import()));
    this.shownActions = '';
    this.sync();
  }

  private extra(icon: string, name: string, pressed: () => void): St.Button {
    const tile = namedChoice(new St.Bin({ style_class: 'kestrel-customise-save', width: TILE.width, height: TILE.height, child: new St.Icon({ icon_name: icon, icon_size: 18 }) }), name);
    tile.connect('clicked', pressed);
    return tile;
  }

  private name(initial: string, label: string, named: (name: string) => void): void {
    const naming = new NameTheme(initial, label, name => {
      named(name);
      this.list();
    });
    this.actor.set_child(naming.actor);
    naming.focus();
  }

  private async import(): Promise<void> {
    const uri = await this.ask('OpenFile', t('customise-theme-import'), filters());
    if (uri) await this.importFile(Gio.File.new_for_uri(uri));
  }

  async importFile(file: Gio.File): Promise<void> {
    try {
      applyTheme(await installTheme(file));
      this.list();
    } catch (error) {
      if (!(error instanceof Unreadable || error instanceof GLib.Error || error instanceof SyntaxError)) throw error;
      this.problem(t('customise-theme-unreadable'));
    }
  }

  private async export(theme: Theme): Promise<void> {
    const uri = await this.ask('SaveFile', t('customise-theme-export'), { ...filters(), current_name: new GLib.Variant('s', `${theme.name}.${EXTENSION}`) });
    if (!uri) return;
    try {
      await exportTheme(theme, Gio.File.new_for_uri(uri));
    } catch (error) {
      if (!(error instanceof GLib.Error)) throw error;
      this.problem(t('customise-theme-not-exported'));
    }
  }

  private problem(text: string): void {
    this.actions.destroy_all_children();
    this.actions.add_child(new St.Label({ style_class: 'kestrel-customise-problem', text }));
    this.actions.visible = true;
    this.shownActions = '';
  }

  private showActions(theme: Theme, changed: boolean): void {
    const key = `${theme.id} ${changed} ${this.deleting}`;
    if (key === this.shownActions) return;
    this.shownActions = key;
    this.actions.destroy_all_children();
    const buttons = [
      ...theme.user && changed ? [action(t('customise-theme-update'), () => updateTheme(theme))] : [],
      ...theme.user ? [action(t('customise-theme-rename'), () => this.name(theme.name, t('customise-theme-rename'), name => renameTheme(theme, name)))] : [],
      action(t('customise-theme-duplicate'), () => {
        duplicateTheme(theme, t('customise-theme-copy', { name: theme.name }));
        this.list();
      }),
      action(t('customise-theme-export'), () => void this.export(theme)),
      ...theme.user ? [action(t(this.deleting ? 'customise-theme-delete-sure' : 'customise-theme-delete'), () => this.delete(theme))] : [],
    ];
    for (const button of buttons) this.actions.add_child(button);
  }

  private delete(theme: Theme): void {
    if (!this.deleting) {
      this.deleting = true;
      this.sync();
      return;
    }
    this.deleting = false;
    deleteTheme(theme);
    this.list();
  }

  sync(): void {
    const worn = wornTheme(this.listed);
    for (const [id, tile] of this.tiles) tile.checked = id === worn?.theme.id;
    this.actions.visible = !!worn;
    if (worn) this.showActions(worn.theme, worn.changed);
  }
}
