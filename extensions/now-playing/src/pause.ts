import type { Extension, MediaPlayer } from '@luft/extension-api';

type Granted = 'taskbar' | 'media' | 'popups';

const LATER_MS = 5 * 60 * 1000;

export type Hiding = 'never' | 'later' | 'now';

/** Decides when a paused player has been left alone long enough to go. */
export class Pause {
  private player: string | null = null;
  private timer: { dispose(): void } | null = null;
  private over = false;

  constructor(private readonly extension: Extension<Granted>, private readonly changed: () => void) {}

  private get hiding(): Hiding {
    return this.extension.settings.get<Hiding>('hide-paused');
  }

  hides(player: MediaPlayer): boolean {
    if (player.playing || this.hiding === 'never') return false;
    return this.hiding === 'now' || (this.over && this.player === player.id);
  }

  follow(player: MediaPlayer | null): void {
    const waiting = player && !player.playing && this.hiding === 'later' ? player.id : null;
    if (waiting === this.player) return;
    this.timer?.dispose();
    this.player = waiting;
    this.over = false;
    this.timer = waiting === null ? null : this.extension.timers.timeout(LATER_MS, () => {
      this.over = true;
      this.changed();
    });
  }
}
