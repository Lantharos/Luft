import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

const SAVE_AFTER_MS = 800;
const SELECTION_ALPHA = 60;

/** Text people write straight into a widget, kept a moment after they stop typing. */
export class Writing {
  readonly actor: St.Widget;
  readonly text: Clutter.Text;
  private waiting = 0;

  constructor(style: string, initial: string, placeholder: string, private readonly kept: (text: string) => void, editable: boolean, singleLine = false) {
    this.actor = new St.Widget({ style_class: style, layout_manager: new Clutter.BinLayout(), reactive: editable, x_expand: true, y_expand: !singleLine });
    this.text = new Clutter.Text({
      text: initial, editable, selectable: editable, reactive: editable, single_line_mode: singleLine, activatable: false,
      line_wrap: !singleLine, line_wrap_mode: Pango.WrapMode.WORD_CHAR, ellipsize: singleLine ? Pango.EllipsizeMode.END : Pango.EllipsizeMode.NONE,
      x_expand: true, y_expand: !singleLine, y_align: Clutter.ActorAlign.START,
    });
    const hint = new St.Label({ style_class: `${style} kestrel-widget-hint`, text: placeholder, y_align: Clutter.ActorAlign.START, visible: !initial });
    hint.clutter_text.line_wrap = !singleLine;
    this.actor.add_child(hint);
    this.actor.add_child(this.text);
    this.actor.connect('style-changed', () => {
      const node = this.actor.get_theme_node();
      const ink = node.get_foreground_color();
      this.text.color = ink;
      this.text.cursor_color = ink;
      this.text.selection_color = new Cogl.Color({ red: ink.red, green: ink.green, blue: ink.blue, alpha: SELECTION_ALPHA });
      this.text.font_description = node.get_font();
    });
    this.actor.connect('button-press-event', () => {
      if (global.display.focus_window) global.display.unset_input_focus(global.get_current_time());
      this.text.grab_key_focus();
      return Clutter.EVENT_PROPAGATE;
    });
    this.text.connect('text-changed', () => {
      hint.visible = !this.text.text;
      if (this.waiting) GLib.source_remove(this.waiting);
      this.waiting = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SAVE_AFTER_MS, () => {
        this.waiting = 0;
        this.kept(this.text.text);
        return GLib.SOURCE_REMOVE;
      });
    });
    this.text.connect('key-focus-out', () => this.flush());
    this.actor.connect('destroy', () => this.flush());
  }

  private flush(): void {
    if (!this.waiting) return;
    GLib.source_remove(this.waiting);
    this.waiting = 0;
    this.kept(this.text.text);
  }
}
