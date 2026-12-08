import Clutter from 'gi://Clutter';
import type Meta from 'gi://Meta';
import type Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from '../../../core/main.js';
import { MonitorConstraint } from '../../../core/stage/layout.js';
import { appIcon } from '../../../appearance/icons/appIcons.js';
import { styleSurface } from '../../../appearance/glass/kestrelGlass.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import { AlertView, type Answer } from './alertView.js';

const APP_ICON_SIZE = 44;
const RISE = 16;

/** An alert on its own in the middle of the screen, in glass, under its app's icon. It blocks nothing else. */
export class StandaloneAlert {
  private readonly root = new St.Widget({ layout_manager: new Clutter.BinLayout() });
  readonly view: AlertView;

  constructor(alert: Meta.Alert, app: Shell.App | null, answer: (answer: Answer) => void) {
    const icon = app && appIcon(app, APP_ICON_SIZE, { style_class: 'kestrel-dialog-app-icon', x_align: Clutter.ActorAlign.START });
    this.view = new AlertView(alert, icon, answer);
    this.view.set({ x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
    this.view.add_style_class_name('kestrel-alert-standalone');
    styleSurface(this.view);

    this.root.add_constraint(new MonitorConstraint({ index: global.display.get_current_monitor() }));
    this.root.add_child(this.view);
    Main.layoutManager.modalDialogGroup.add_child(this.root);

    this.view.set({ opacity: 0, translation_y: RISE });
    animateActor(this.view, { opacity: 255, translation_y: 0, duration: Duration.moderate, curve: Curve.settle });
    this.view.focus();
  }

  focus(): void {
    this.view.focus();
  }

  close(): void {
    const keyFocus = global.stage.key_focus;
    if (keyFocus && this.view.contains(keyFocus)) global.stage.set_key_focus(null);
    animateActor(this.view, {
      opacity: 0, translation_y: RISE, duration: Duration.quick, curve: Curve.gentle,
      onStopped: () => this.root.destroy(),
    });
  }
}
