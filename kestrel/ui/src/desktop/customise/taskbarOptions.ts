import Clutter from 'gi://Clutter';

import { Segments } from '../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../shared/i18n/index.js';
import { KESTREL, settingsOf } from './look/settings.js';
import { separator, tool } from './toolbar.js';

const STYLES = ['bar', 'separate', 'floating'] as const;
const LOOKS = ['glass', 'solid', 'transparent', 'accent'] as const;

/** How the taskbar is shaped and how it looks, changed live as they're picked. */
export class TaskbarOptions {
  readonly tools: Clutter.Actor[];
  private readonly settings = settingsOf(KESTREL);
  private readonly styles = new Segments(STYLES.map(style => ({ value: style, label: t(`customise-taskbar-${style}`) })),
    style => this.settings.set_string('taskbar-style', style));
  private readonly looks = new Segments(LOOKS.map(look => ({ value: look, label: t(`customise-taskbar-${look}`) })),
    look => this.settings.set_string('taskbar-look', look));

  constructor(arrange: () => void) {
    for (const segments of [this.styles, this.looks]) segments.actor.y_align = Clutter.ActorAlign.CENTER;
    this.tools = [this.styles.actor, this.looks.actor, separator(), tool(t('customise-taskbar-arrange'), arrange)];
    this.sync();
  }

  sync(): void {
    this.styles.sync(this.settings.get_string('taskbar-style') as (typeof STYLES)[number]);
    this.looks.sync(this.settings.get_string('taskbar-look') as (typeof LOOKS)[number]);
  }
}
