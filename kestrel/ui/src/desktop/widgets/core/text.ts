import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

export function label(style: string, props: Partial<St.Label.ConstructorProps> = {}): St.Label {
  const made = new St.Label({ style_class: style, y_align: Clutter.ActorAlign.CENTER, ...props });
  made.clutter_text.ellipsize = Pango.EllipsizeMode.END;
  return made;
}

export function wrapped(style: string, text: string): St.Label {
  const made = new St.Label({ style_class: style, text });
  made.clutter_text.line_wrap = true;
  made.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
  return made;
}

export function setText(target: St.Label, text: string): void {
  if (target.text !== text) target.text = text;
}

export function column(style: string, children: Clutter.Actor[] = [], props: Partial<St.BoxLayout.ConstructorProps> = {}): St.BoxLayout {
  const box = new St.BoxLayout({ style_class: style, orientation: Clutter.Orientation.VERTICAL, ...props });
  for (const child of children) box.add_child(child);
  return box;
}

export function row(style: string, children: Clutter.Actor[] = [], props: Partial<St.BoxLayout.ConstructorProps> = {}): St.BoxLayout {
  const box = new St.BoxLayout({ style_class: style, ...props });
  for (const child of children) box.add_child(child);
  return box;
}

export const spacer = () => new St.Widget({ x_expand: true, y_expand: true });

/** Rebuilds a list of rows only when what they show changed. */
export function keyedRows<Item>(box: St.BoxLayout, key: (items: readonly Item[]) => string, build: (item: Item) => Clutter.Actor): (items: readonly Item[]) => void {
  let shown = '';
  return items => {
    const next = key(items);
    if (next === shown) return;
    shown = next;
    box.destroy_all_children();
    for (const item of items) box.add_child(build(item));
  };
}
