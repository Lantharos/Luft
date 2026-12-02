import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { askFileChooser } from '../../../../extensions/api/v1/desktop/picking.js';
import { t } from '../../../../shared/i18n/index.js';
import type { OptionField } from '../../core/types.js';
import { choiceOf, picturesFolder, type PhotoChoice } from '../../kinds/photos/album.js';
import { segmented } from '../segmented.js';
import type { FieldEditor } from './field.js';

const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/heif', 'image/avif', 'image/jxl', 'image/gif', 'image/tiff'];

function ask(source: PhotoChoice['source']): Promise<string[]> {
  return askFileChooser('OpenFile', t(source === 'folder' ? 'widgets-photo-choose-folder' : 'widgets-photo-choose-photo'), source === 'folder'
    ? { directory: GLib.Variant.new_boolean(true) }
    : { filters: new GLib.Variant('a(sa(us))', [[t('widgets-photo-photos'), IMAGES.map((type): [number, string] => [1, type])]]) });
}

/** Where a photo widget's pictures come from: a folder to go through, or one photo. */
export const photosField: FieldEditor<Extract<OptionField, { type: 'photos' }>> = (_field, options, changed, host) => {
  let choice = { ...choiceOf(options) };
  const box = new St.BoxLayout({ style_class: 'kestrel-widgets-option-list', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  const name = new St.Label({ x_expand: true, y_align: Clutter.ActorAlign.CENTER });
  const content = new St.BoxLayout({ style_class: 'kestrel-widgets-option-row', x_expand: true });
  content.add_child(name);
  content.add_child(new St.Icon({ icon_name: 'document-open-symbolic', icon_size: 16 }));
  const pick = new St.Button({ style_class: 'kestrel-widgets-option-item', child: content, can_focus: true, x_expand: true });
  const show = () => {
    const path = choice.source === 'folder' ? choice.folder || picturesFolder() : choice.photo;
    name.text = path ? GLib.path_get_basename(path) : t('widgets-photo-choose-photo');
    pick.accessible_name = name.text;
  };
  const update = (patch: Partial<PhotoChoice>) => {
    choice = { ...choice, ...patch };
    changed(patch);
    show();
  };
  pick.connect('clicked', async () => {
    const [uri] = await host.stepAside(() => ask(choice.source));
    const path = uri && Gio.File.new_for_uri(uri).get_path();
    if (path) update(choice.source === 'folder' ? { folder: path } : { photo: path });
  });
  box.add_child(segmented<PhotoChoice['source']>([{ value: 'folder', label: t('widgets-photo-folder') }, { value: 'photo', label: t('widgets-photo-one') }],
    choice.source, source => update({ source })));
  box.add_child(pick);
  show();
  return box;
};
