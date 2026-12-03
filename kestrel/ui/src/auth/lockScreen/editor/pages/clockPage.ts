import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import type { MonumentClock } from '../../../monument/clock.js';
import { FACES } from '../../../monument/faces.js';
import { CLOCK_COLORS } from '../../look/clockColor.js';
import { CLOCK_FACES, type ClockFace, type DatePosition, type LockLook, type LookSource } from '../../look/look.js';
import { choice, row, Segments } from './tiles.js';

const SAMPLE_SIZE = 26;

export class ClockPage {
  readonly actor = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-lock-page' });
  private readonly faces = new Map<ClockFace, St.Button>();
  private readonly colors = new Map<string, St.Button>();
  private readonly date: Segments<DatePosition>;

  constructor(private readonly look: LookSource, clock: MonumentClock) {
    this.actor.add_child(row(CLOCK_FACES.map(name => {
      const face = FACES[name];
      const sample = new St.Label({
        text: clock.sample(face),
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        style: `font-family: "${face.family}"; font-weight: ${face.weight}; font-size: ${SAMPLE_SIZE}px; letter-spacing: ${(face.tracking * SAMPLE_SIZE).toFixed(2)}px;`,
      });
      const button = choice(sample, 'kestrel-lock-choice kestrel-lock-face');
      button.connect('clicked', () => this.change({ clock: name }));
      this.faces.set(name, button);
      return button;
    })));

    const auto = choice(new St.Label({ text: t('lock-editor-color-auto'), y_align: Clutter.ActorAlign.CENTER }), 'kestrel-lock-swatch kestrel-lock-swatch-auto');
    auto.connect('clicked', () => this.change({ clockColor: '' }));
    this.colors.set('', auto);
    this.actor.add_child(row([auto, ...CLOCK_COLORS.map(color => {
      const swatch = choice(new St.Widget({ style_class: 'kestrel-lock-swatch-fill', style: `background-color: ${color};` }), 'kestrel-lock-swatch');
      swatch.connect('clicked', () => this.change({ clockColor: color }));
      this.colors.set(color, swatch);
      return swatch;
    })]));

    this.date = new Segments<DatePosition>([
      { value: 'above', label: t('lock-editor-date-above') },
      { value: 'below', label: t('lock-editor-date-below') },
    ], date => this.change({ date }));
    this.actor.add_child(this.date.actor);
  }

  private change(part: Partial<LockLook>): void {
    this.look.look = { ...this.look.look, ...part };
  }

  sync({ clock, clockColor, date }: LockLook): void {
    for (const [face, button] of this.faces) button.checked = face === clock;
    for (const [color, button] of this.colors) button.checked = color === clockColor;
    this.date.sync(date);
  }

  destroy(): void {
    this.actor.destroy();
  }
}
