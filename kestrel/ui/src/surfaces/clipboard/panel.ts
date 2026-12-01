import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import type { ContextMenus } from '../../desktop/menus/contextMenus.js';
import { localized, t } from '../../shared/i18n/index.js';
import { blurSurface } from '../../shared/layout/surface.js';
import { boxCenter, findAnchor, heightNear, placeNear, type Anchor, type Box } from '../../shared/layout/placement.js';
import type { TextInput } from '../../shared/input/textInput.js';
import { CollapseLayout, grow, leap, vanish } from '../../shared/motion/collapse.js';
import { leapers, moveRows, placeAfter } from '../../shared/motion/rows.js';
import { ClipboardHistory, entryKey, TEXT_MIME_TYPES, type ClipboardEntry } from './history.js';
import type { Thumbnail } from '../../shared/display/thumbnail.js';

const PASTE_DELAY_MS = 120;
const RESTORE_DELAY_MS = 500;
const SLIDE_DISTANCE = 8;
const WIDTH = 420;
const MAXIMUM_HEIGHT = 480;

function textContent(text: string): Partial<St.Button.ConstructorProps> {
  const label = new St.Label({ text: text.trim().replace(/\s+/g, ' '), style_class: 'kestrel-clipboard-text', x_expand: true, x_align: Clutter.ActorAlign.FILL });
  label.clutter_text.line_wrap = true;
  label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
  label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
  label.clutter_text.line_alignment = Pango.Alignment.LEFT;
  return { child: label, style_class: 'kestrel-clipboard-row', accessible_name: label.text };
}

function imageContent({ content, width, height, imageWidth, imageHeight }: Thumbnail): Partial<St.Button.ConstructorProps> {
  return {
    child: new Clutter.Actor({ content, width, height, x_expand: true, x_align: Clutter.ActorAlign.START }),
    style_class: 'kestrel-clipboard-row kestrel-clipboard-image',
    accessible_name: t('clipboard-image', { width: imageWidth, height: imageHeight }),
  };
}

const contentOf = (entry: ClipboardEntry) => entry.kind === 'text' ? textContent(entry.text) : imageContent(entry.thumbnail);
const looks = (entry: ClipboardEntry) => entry.kind === 'text' ? entry.text : entry.thumbnail;

interface Row {
  readonly button: St.Button;
  entry: ClipboardEntry;
  look: string | Thumbnail;
}

export class ClipboardPanel {
  readonly actor = new St.BoxLayout({
    name: 'kestrel-clipboard', orientation: Clutter.Orientation.VERTICAL,
    style_class: 'kestrel-popover kestrel-clipboard', visible: false, reactive: true,
  });
  private readonly list = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-clipboard-list',
    layout_manager: new CollapseLayout({ orientation: Clutter.Orientation.VERTICAL }) });
  private readonly scroll = new St.ScrollView({
    hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, height: 0, y_expand: true, child: this.list,
  });
  private readonly history: ClipboardHistory;
  private dirty = true;
  private relabel = false;
  private readonly rows = new Map<string, Row>();
  private keyboard: Clutter.VirtualInputDevice | null = null;
  private anchor: Anchor | null = null;
  private above = false;

  constructor(
    private readonly menus: ContextMenus,
    private readonly close: () => void,
    private readonly layoutChanged: () => void,
    private readonly input: TextInput,
  ) {
    blurSurface(this.actor);
    this.history = new ClipboardHistory(() => {
      this.dirty = true;
      if (this.actor.visible) this.refresh(true);
    });
    this.actor.add_child(this.scroll);
    const footer = new St.BoxLayout({ style_class: 'kestrel-clipboard-footer' });
    const clear = new St.Button({ style_class: 'kestrel-text-button', can_focus: true, track_hover: true, x_expand: true, x_align: Clutter.ActorAlign.END });
    localized(clear, () => (clear.label = t('clipboard-clear-all')));
    clear.connect('clicked', () => {
      this.clear();
      this.close();
    });
    footer.add_child(clear);
    this.actor.add_child(footer);
    this.actor.connect('destroy', () => this.history.destroy());
    localized(this.actor, () => (this.dirty = this.relabel = true));
  }

  get available(): boolean {
    return this.history.entries.length > 0;
  }

  get entries(): readonly ClipboardEntry[] {
    return this.history.entries;
  }

  clear(): void {
    this.history.clear();
  }

  keep(entry: ClipboardEntry): void {
    void this.history.put(entry);
  }

  open(): void {
    this.refresh(false);
    this.focusFirst();
  }

  locate(): [number, number] {
    this.anchor = findAnchor(this.input.caret);
    return boxCenter(this.anchor.box);
  }

  get slideDistance(): number {
    return this.above ? SLIDE_DISTANCE : -SLIDE_DISTANCE;
  }

  place(limit: number, area: Box): void {
    if (!this.anchor) return;
    const height = heightNear(this.anchor, area, this.preferredHeight(WIDTH, Math.min(limit, MAXIMUM_HEIGHT)));
    const { x, y, above } = placeNear(this.anchor, WIDTH, height, area);
    this.above = above;
    this.actor.set_size(WIDTH, height);
    this.actor.set_position(x, y);
  }

  private preferredHeight(width: number, limit: number): number {
    const theme = this.actor.get_theme_node();
    const contentWidth = width - theme.get_horizontal_padding();
    const footer = this.actor.get_last_child()!.get_preferred_height(contentWidth)[1];
    const list = this.list.get_preferred_height(contentWidth)[1];
    return Math.min(limit, list + footer + theme.get_length('spacing') + theme.get_vertical_padding());
  }

  private refresh(animate: boolean): void {
    if (!this.dirty) return;
    this.dirty = false;
    const entries = this.history.entries;
    const kept = new Set(entries.map(entryKey));
    const resized = () => this.layoutChanged();
    const focus = global.stage.get_key_focus();
    let lostFocus = false;
    for (const [key, { button }] of this.rows) {
      if (kept.has(key)) continue;
      lostFocus ||= button === focus;
      if (animate) vanish(button, resized);
      else button.destroy();
      this.rows.delete(key);
    }
    const leapt = animate ? leapers(this.list, entries.flatMap(entry => this.rows.get(entryKey(entry))?.button ?? [])) : new Set<Clutter.Actor>();
    moveRows(this.list, () => entries.reduce<Clutter.Actor | null>((previous, entry) => {
      const key = entryKey(entry);
      let row = this.rows.get(key);
      const added = !row;
      if (!row) {
        row = this.row(entry);
        this.rows.set(key, row);
        this.list.add_child(row.button);
      } else if (this.relabel || row.look !== looks(entry)) {
        row.button.set(contentOf(entry));
        row.look = looks(entry);
      }
      row.entry = entry;
      if (leapt.has(row.button)) leap(row.button, this.list.width, resized);
      placeAfter(this.list, row.button, previous);
      if (animate && added) grow(row.button, this.list.width, resized);
      return row.button;
    }, null), 'y', leapt);
    this.relabel = false;
    if (lostFocus) this.focusFirst();
    if (this.actor.visible) this.layoutChanged();
  }

  private focusFirst(): void {
    const [first] = this.history.entries;
    if (first) this.rows.get(entryKey(first))!.button.grab_key_focus();
  }

  private row(entry: ClipboardEntry): Row {
    const button = new St.Button({ x_expand: true, can_focus: true, track_hover: true, ...contentOf(entry) });
    const row: Row = { button, entry, look: looks(entry) };
    button.connect('clicked', () => this.paste(row.entry));
    button.connect('key-press-event', (_actor, event) => {
      if (event.get_key_symbol() !== Clutter.KEY_Delete) return Clutter.EVENT_PROPAGATE;
      this.history.remove(row.entry);
      return Clutter.EVENT_STOP;
    });
    button.connect('key-focus-in', () => {
      const [, y] = button.get_transformed_position();
      const [, top] = this.scroll.get_transformed_position();
      if (y < top) this.scroll.vadjustment.value += y - top;
      else if (y + button.height > top + this.scroll.height) this.scroll.vadjustment.value += y + button.height - top - this.scroll.height;
    });
    this.menus.bind(button, () => [
      { label: t('clipboard-paste'), run: () => this.paste(row.entry) },
      { label: t('clipboard-copy'), run: () => { this.keep(row.entry); this.close(); } },
      { label: t('clipboard-remove'), run: () => this.history.remove(row.entry) },
    ]);
    return row;
  }

  private copy(text: string): void {
    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, text);
  }

  pasteWithoutKeeping(text: string): void {
    const clipboard = St.Clipboard.get_default();
    const mimetypes = clipboard.get_mimetypes(St.ClipboardType.CLIPBOARD);
    const paste = (restore: () => void) => {
      this.history.quietly(() => this.copy(text));
      this.sendPaste(() => GLib.timeout_add(GLib.PRIORITY_DEFAULT, RESTORE_DELAY_MS, () => {
        this.history.quietly(restore);
        return GLib.SOURCE_REMOVE;
      }));
    };
    const [mimetype] = mimetypes;
    if (mimetypes.some(type => TEXT_MIME_TYPES.includes(type)))
      clipboard.get_text(St.ClipboardType.CLIPBOARD, (_clipboard, previous) => paste(() => this.copy(previous ?? '')));
    else if (mimetype)
      clipboard.get_content(St.ClipboardType.CLIPBOARD, mimetype, (_clipboard, bytes) => {
        const previous = bytes && new GLib.Bytes(bytes.toArray());
        paste(() => previous && clipboard.set_content(St.ClipboardType.CLIPBOARD, mimetype, previous));
      });
    else paste(() => {});
  }

  paste(entry: ClipboardEntry): void {
    this.close();
    void this.history.put(entry).then(() => this.sendPaste());
  }

  private sendPaste(sent?: () => void): void {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, PASTE_DELAY_MS, () => {
      const app = Shell.WindowTracker.get_default().focus_app;
      const terminal = app?.get_app_info()?.get_categories()?.split(';').includes('TerminalEmulator') ?? false;
      this.keyboard ??= global.stage.context.get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
      const keyboard = this.keyboard;
      const keys = terminal ? [Clutter.KEY_Control_L, Clutter.KEY_Shift_L, Clutter.KEY_v] : [Clutter.KEY_Control_L, Clutter.KEY_v];
      const time = GLib.get_monotonic_time();
      for (const key of keys) keyboard.notify_keyval(time, key, Clutter.KeyState.PRESSED);
      for (const key of keys.reverse()) keyboard.notify_keyval(time, key, Clutter.KeyState.RELEASED);
      sent?.();
      return GLib.SOURCE_REMOVE;
    });
  }
}
