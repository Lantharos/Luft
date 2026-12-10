import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { styleSurface } from '../../appearance/glass/kestrelGlass.js';
import { t } from '../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../shared/motion/motion.js';

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The one floating toolbar while customising, showing the tools for whatever is picked. */
export class Toolbar {
  readonly actor = new St.BoxLayout({ name: 'kestrel-customise-toolbar', style_class: 'kestrel-customise-toolbar', orientation: Clutter.Orientation.VERTICAL, reactive: true });
  private readonly above = new St.Bin({ style_class: 'kestrel-customise-above', x_align: Clutter.ActorAlign.CENTER, visible: false });
  private readonly row = new St.BoxLayout({ style_class: 'kestrel-customise-row', x_align: Clutter.ActorAlign.CENTER });

  constructor() {
    styleSurface(this.actor, 26);
    this.actor.add_child(this.above);
    this.actor.add_child(this.row);
  }

  show(tools: Clutter.Actor[]): void {
    for (const child of this.row.get_children()) this.row.remove_child(child);
    for (const tool of tools) {
      tool.get_parent()?.remove_child(tool);
      this.row.add_child(tool);
    }
    this.row.opacity = 0;
    animateActor(this.row, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
  }

  showAbove(content: Clutter.Actor | null): void {
    content?.get_parent()?.remove_child(content);
    this.above.set_child(content);
    this.above.visible = !!content;
  }
}

export function separator(): St.Widget {
  return new St.Widget({ style_class: 'kestrel-customise-separator', y_align: Clutter.ActorAlign.CENTER });
}

export function tool(label: string, pressed: () => void, primary = false): St.Button {
  const button = new St.Button({ style_class: `kestrel-customise-tool${primary ? ' kestrel-customise-primary' : ''}`, label, can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  button.connect('clicked', pressed);
  return button;
}

export function back(pressed: () => void): St.Button {
  const button = new St.Button({ style_class: 'kestrel-customise-tool kestrel-customise-back', can_focus: true, accessible_name: t('customise-back'),
    child: new St.Icon({ icon_name: 'go-previous-symbolic', icon_size: 16 }), y_align: Clutter.ActorAlign.CENTER });
  button.connect('clicked', pressed);
  return button;
}
