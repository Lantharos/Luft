import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as KestrelUi from '../../../kestrelUi.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';

/** A Details toggle over a block of wrapped monospace text people can scroll through and select, closed at first. */
export const AlertDetails = GObject.registerClass(class AlertDetails extends St.BoxLayout {
  private readonly arrow = new St.Icon({ style_class: 'kestrel-alert-details-arrow', icon_name: 'pan-end-symbolic' });
  private readonly scroll: St.ScrollView;

  constructor(text: string) {
    super({ style_class: 'kestrel-alert-details', orientation: Clutter.Orientation.VERTICAL, x_expand: true });

    const label = new St.Label({ style_class: 'kestrel-alert-details-text', text });
    label.clutter_text.set({
      selectable: true,
      reactive: true,
      line_wrap: true,
      line_wrap_mode: Pango.WrapMode.WORD_CHAR,
      ellipsize: Pango.EllipsizeMode.NONE,
    });
    const viewport = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL });
    viewport.add_child(label);
    this.scroll = new St.ScrollView({
      style_class: 'kestrel-alert-details-scroll kestrel-dialog-scroll',
      child: viewport,
      visible: false,
    });

    const toggleBox = new St.BoxLayout();
    toggleBox.add_child(this.arrow);
    toggleBox.add_child(new St.Label({ text: KestrelUi.t('alert-details'), y_align: Clutter.ActorAlign.CENTER }));
    const toggle = new St.Button({
      style_class: 'kestrel-alert-details-toggle',
      child: toggleBox,
      can_focus: true,
      toggle_mode: true,
      x_align: Clutter.ActorAlign.START,
    });
    toggle.connect('notify::checked', () => this.reveal(toggle.checked));
    this.arrow.set_pivot_point(0.5, 0.5);

    this.add_child(toggle);
    this.add_child(this.scroll);
  }

  private reveal(open: boolean): void {
    this.scroll.visible = open;
    animateActor(this.arrow, { rotation_angle_z: open ? 90 : 0, duration: Duration.quick, curve: Curve.gentle });
  }
});
