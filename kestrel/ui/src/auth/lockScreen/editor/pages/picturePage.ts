import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { isDark } from '../../../../shared/display/scheme.js';
import { createThumbnail, type ThumbnailBounds } from '../../../../shared/display/thumbnail.js';
import { t } from '../../../../shared/i18n/index.js';
import type { LockLook, LookSource } from '../../look/look.js';
import { materialFrost } from '../../look/materials.js';
import { folderUri, isFolder, nextPhoto, recentPhotos } from '../../look/picture.js';
import type { Bakery } from './bakery.js';
import { choice, namedChoice, Picture, row } from './tiles.js';

const RECENT = 5;
const WIDEST = 2.2;

export type AskPicture = (folder: boolean) => Promise<Gio.File | null>;

export class PicturePage {
  readonly actor = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-lock-page' });
  private readonly row = row([]);
  private readonly photos = new St.BoxLayout({ style_class: 'kestrel-lock-editor-row' });
  private readonly cancellable = new Gio.Cancellable();
  private readonly wallpaper: St.Button;
  private readonly choices = new Map<string, St.Button>();
  private readonly bounds: ThumbnailBounds;
  private readonly recent: Promise<string[]>;
  private readonly cancelWallpaper: () => void;
  private listing: Promise<void> | null = null;
  private listed = false;

  constructor(private readonly look: LookSource, bakery: Bakery, tile: ThumbnailBounds, private readonly ask: AskPicture) {
    this.bounds = { ...tile, width: Math.round(tile.height * WIDEST), cover: false };
    this.recent = recentPhotos(RECENT, this.cancellable);
    const wallpaper = new Picture(tile);
    this.cancelWallpaper = bakery.bake(materialFrost('clear', isDark() ? 'dark' : 'light'), null, tile, thumbnail => wallpaper.show(thumbnail));
    this.wallpaper = namedChoice(wallpaper.actor, t('lock-editor-wallpaper'));
    this.wallpaper.connect('clicked', () => this.change('', ''));
    this.row.add_child(this.wallpaper);
    this.row.add_child(this.photos);
    this.actor.add_child(this.row);
    this.actor.add_child(row(['photo', 'folder'].map(kind => {
      const button = choice(new St.Label({ text: t(`lock-editor-choose-${kind}`) }), 'kestrel-lock-segment kestrel-lock-action');
      button.connect('clicked', () => void this.choose(kind === 'folder'));
      return button;
    })));
    this.actor.connect('destroy', () => {
      this.cancellable.cancel();
      this.cancelWallpaper();
    });
  }

  private async choose(folder: boolean): Promise<void> {
    const file = await this.ask(folder);
    if (!file) return;
    if (!folder) {
      this.change(file.get_uri(), '');
      return;
    }
    const picture = folderUri(file);
    this.change(picture, await nextPhoto(picture, ''));
  }

  private change(picture: string, shown: string): void {
    this.look.look = { ...this.look.look, picture, shown };
  }

  private async list({ picture, shown }: LockLook): Promise<void> {
    const recent = await this.recent;
    this.photos.destroy_all_children();
    this.choices.clear();
    if (isFolder(picture)) this.addPhoto(picture, shown, Gio.File.new_for_uri(picture).get_basename()!);
    else if (picture && !recent.includes(picture)) this.addPhoto(picture, picture);
    for (const uri of recent) this.addPhoto(uri, uri);
    this.listing = null;
    this.listed = true;
    this.sync(this.look.look);
  }

  private addPhoto(picture: string, shown: string, name?: string): void {
    const tile = new Picture(this.bounds);
    if (shown) void this.thumbnail(shown, tile);
    const button = name ? namedChoice(tile.actor, name) : choice(tile.actor);
    button.connect('clicked', () => this.change(picture, isFolder(picture) ? shown : ''));
    this.choices.set(picture, button);
    this.photos.add_child(button);
  }

  private async thumbnail(uri: string, tile: Picture): Promise<void> {
    const thumbnail = await createThumbnail(Gio.File.new_for_uri(uri), this.bounds);
    if (thumbnail) tile.show(thumbnail);
  }

  sync(look: LockLook): void {
    if (!this.listed || (look.picture && !this.choices.has(look.picture))) this.listing ??= this.list(look);
    this.wallpaper.checked = !look.picture;
    for (const [picture, button] of this.choices) button.checked = picture === look.picture;
  }
}
