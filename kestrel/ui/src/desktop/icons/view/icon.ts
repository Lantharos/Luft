import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import type { Metrics } from '../preferences.js';
import type { Entry } from '../sources/entry.js';
import { artwork } from './artwork.js';

const INSET = 4;
const SHADOW_REACH = 10;

const IconActor = GObject.registerClass(class IconActor extends St.BoxLayout {
  vfunc_get_paint_volume(volume: Clutter.PaintVolume): boolean {
    volume.set_from_allocation(this);
    volume.union_box(new Clutter.ActorBox({ x1: -SHADOW_REACH, y1: -SHADOW_REACH, x2: this.width + SHADOW_REACH, y2: this.height + SHADOW_REACH }));
    return true;
  }
});

export class DesktopIcon {
  readonly actor = new IconActor({
    style_class: 'kestrel-desktop-icon', orientation: Clutter.Orientation.VERTICAL, reactive: true, can_focus: true, track_hover: true,
  });
  private art: St.Bin;
  private readonly label = new St.Label({ style_class: 'kestrel-desktop-label', x_expand: true });
  private renaming: St.Entry | null = null;

  constructor(private current: Entry, private metrics: Metrics) {
    this.label.clutter_text.ellipsize = Pango.EllipsizeMode.MIDDLE;
    this.art = artwork(current, metrics.icon);
    this.actor.add_child(this.art);
    this.actor.add_child(this.label);
    this.show(current);
  }

  get entry(): Entry {
    return this.current;
  }

  private show(entry: Entry): void {
    this.label.text = entry.name;
    this.actor.accessible_name = entry.name;
    this.actor.set_size(this.metrics.cell.width - 2 * INSET, this.metrics.cell.height - 2 * INSET);
  }

  update(entry: Entry, metrics: Metrics): void {
    const changed = entry.signature !== this.current.signature || metrics !== this.metrics;
    this.current = entry;
    if (!changed) return;
    this.metrics = metrics;
    const art = artwork(entry, metrics.icon);
    this.actor.replace_child(this.art, art);
    this.art.destroy();
    this.art = art;
    this.show(entry);
  }

  place(x: number, y: number): void {
    this.actor.set_position(x + INSET, y + INSET);
  }

  set selected(selected: boolean) {
    if (selected) this.actor.add_style_pseudo_class('selected');
    else this.actor.remove_style_pseudo_class('selected');
  }

  set dropping(dropping: boolean) {
    if (dropping) this.actor.add_style_class_name('drop-into');
    else this.actor.remove_style_class_name('drop-into');
  }

  get artActor(): St.Bin {
    return this.art;
  }

  rename(done: (name: string | null) => void): void {
    if (this.renaming) return;
    const entry = new St.Entry({ style_class: 'kestrel-desktop-rename', text: this.current.name, x_expand: true, can_focus: true });
    const text = entry.clutter_text;
    text.line_wrap = true;
    text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
    text.single_line_mode = false;
    text.line_alignment = Pango.Alignment.CENTER;
    text.activatable = true;
    this.renaming = entry;
    this.label.hide();
    this.actor.add_child(entry);
    let finished = false;
    const finish = (name: string | null) => {
      if (finished) return;
      finished = true;
      this.renaming = null;
      this.label.show();
      this.actor.grab_key_focus();
      GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { entry.destroy(); return GLib.SOURCE_REMOVE; });
      done(name?.trim() && name.trim() !== this.current.name ? name.trim() : null);
    };
    text.connect('activate', () => finish(text.text));
    text.connect('key-focus-out', () => finish(text.text));
    text.connect('key-press-event', (_text, event) => {
      if (event.get_key_symbol() !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
      finish(null);
      return Clutter.EVENT_STOP;
    });
    entry.grab_key_focus();
    const stem = this.current.folder ? this.current.name.length : this.current.name.lastIndexOf('.');
    text.set_selection(0, stem > 0 ? stem : this.current.name.length);
  }

  get isRenaming(): boolean {
    return this.renaming !== null;
  }

  destroy(): void {
    this.actor.destroy();
  }
}
