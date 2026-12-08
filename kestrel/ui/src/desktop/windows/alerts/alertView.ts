import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import { MessageDialogContent } from '../../../shared/dialogs/dialog.js';
import { addContextMenu } from '../../../shared/widgets/shellEntry.js';
import { AlertDetails } from './details.js';

const STACKED_FROM = 4;
const KEYBOARD_CLASS = 'kestrel-alert-keyboard';
const NAVIGATION_KEYS = new Map([
  [Clutter.KEY_Left, St.DirectionType.LEFT],
  [Clutter.KEY_Right, St.DirectionType.RIGHT],
  [Clutter.KEY_Up, St.DirectionType.UP],
  [Clutter.KEY_Down, St.DirectionType.DOWN],
]);
const ROLE_CLASSES: Partial<Record<Meta.AlertRole, string>> = {
  [Meta.AlertRole.DESTRUCTIVE]: 'kestrel-alert-destructive',
};

export type Answer = { index: number; field: string } | null;

/**
 * What an alert says and asks, the same whether it's a sheet or stands on its own: the title and
 * message, the field and details when there are any, and the buttons in the order the app added them.
 */
export const AlertView = GObject.registerClass(class AlertView extends St.BoxLayout {
  private readonly buttonRow: St.BoxLayout;
  private readonly field: St.Entry | null = null;
  private readonly cancelIndex: number;
  private readonly defaultIndex: number;
  private answered = false;

  constructor(private readonly alert: Meta.Alert, header: Clutter.Actor | null, private readonly answer: (answer: Answer) => void) {
    super({
      style_class: 'modal-dialog kestrel-alert',
      orientation: Clutter.Orientation.VERTICAL,
      reactive: true,
      accessible_role: Atk.Role.ALERT,
      accessible_name: alert.get_title(),
    });
    this.get_accessible()?.set_description(alert.get_message());

    const roles = Array.from({ length: alert.get_n_buttons() }, (_, index) => alert.get_button_role(index));
    this.cancelIndex = roles.indexOf(Meta.AlertRole.CANCEL);
    this.defaultIndex = roles.indexOf(Meta.AlertRole.DEFAULT);

    const content = new MessageDialogContent({ title: alert.get_title() || null, description: alert.get_message() || null });
    if (header) content.insert_child_at_index(header, 0);
    this.add_child(content);

    if (alert.has_field()) {
      this.field = new St.Entry({
        style_class: 'kestrel-alert-field',
        text: alert.get_field_text() ?? '',
        hint_text: alert.get_field_placeholder() ?? '',
        can_focus: true,
        x_expand: true,
      });
      this.field.clutter_text.connect('activate', () => this.chooseDefault());
      addContextMenu(this.field);
      content.add_child(this.field);
    }

    const details = alert.get_details();
    if (details !== null) content.add_child(new AlertDetails(details));

    this.buttonRow = new St.BoxLayout({
      style_class: 'modal-dialog-button-box kestrel-alert-buttons',
      orientation: roles.length >= STACKED_FROM ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL,
      x_expand: true,
    });
    (this.buttonRow.layout_manager as Clutter.BoxLayout).homogeneous = true;
    roles.forEach((role, index) => this.buttonRow.add_child(this.button(index, role)));
    this.add_child(this.buttonRow);

    global.focus_manager.add_group(this);
    this.connect('key-press-event', (_actor, event: Clutter.Event) => this.keyPressed(event));
  }

  get initialFocus(): St.Widget {
    return this.field ?? (this.buttonRow.get_child_at_index(Math.max(this.defaultIndex, 0)) as St.Widget);
  }

  focus(): void {
    const current = global.stage.key_focus;
    if (current && this.contains(current)) return;
    this.initialFocus.grab_key_focus();
    if (this.field) this.field.clutter_text.set_selection(0, -1);
  }

  cancel(): void {
    this.settle(null);
  }

  private button(index: number, role: Meta.AlertRole): St.Button {
    const button = new St.Button({
      style_class: `modal-dialog-button ${ROLE_CLASSES[role] ?? ''}`,
      label: this.alert.get_button_label(index),
      can_focus: true,
      reactive: true,
      x_expand: true,
    });
    if (role === Meta.AlertRole.DEFAULT) button.add_style_pseudo_class('default');
    button.connect('clicked', () => this.choose(index));
    return button;
  }

  private keyPressed(event: Clutter.Event): boolean {
    const symbol = event.get_key_symbol();
    if (symbol === Clutter.KEY_Escape) {
      if (this.cancelIndex >= 0) this.choose(this.cancelIndex);
      else this.cancel();
      return Clutter.EVENT_STOP;
    }
    if (symbol === Clutter.KEY_Tab || symbol === Clutter.KEY_ISO_Left_Tab) {
      this.add_style_class_name(KEYBOARD_CLASS);
      return Clutter.EVENT_PROPAGATE;
    }
    const direction = NAVIGATION_KEYS.get(symbol);
    const focused = global.stage.key_focus;
    if (direction === undefined || focused?.get_parent() !== this.buttonRow) return Clutter.EVENT_PROPAGATE;
    this.add_style_class_name(KEYBOARD_CLASS);
    this.buttonRow.navigate_focus(focused, direction, false);
    return Clutter.EVENT_STOP;
  }

  private chooseDefault(): void {
    if (this.defaultIndex >= 0) this.choose(this.defaultIndex);
  }

  private choose(index: number): void {
    this.settle({ index, field: this.field?.text ?? '' });
  }

  private settle(answer: Answer): void {
    if (this.answered) return;
    this.answered = true;
    for (const button of this.buttonRow.get_children()) button.reactive = false;
    this.answer(answer);
  }
});
export type AlertView = InstanceType<typeof AlertView>;
