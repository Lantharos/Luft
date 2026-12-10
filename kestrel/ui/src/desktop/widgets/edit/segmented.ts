import Clutter from 'gi://Clutter';
import St from 'gi://St';

/** A row of choices where one is picked, like Settings' segmented controls. */
export function segmented<Value extends string>(choices: readonly { value: Value; label: string }[], chosen: Value, picked: (value: Value) => void): St.BoxLayout {
  const box = new St.BoxLayout({ style_class: 'kestrel-widgets-segmented', x_align: Clutter.ActorAlign.START });
  const buttons = choices.map(({ value, label }) => {
    const button = new St.Button({ style_class: 'kestrel-widgets-segment', label, can_focus: true, checked: value === chosen });
    button.connect('clicked', () => {
      for (const other of buttons) other.checked = other === button;
      picked(value);
    });
    box.add_child(button);
    return button;
  });
  return box;
}
