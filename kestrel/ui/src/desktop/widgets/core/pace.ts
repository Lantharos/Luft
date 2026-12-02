/**
 * Whether the widgets of one place are seen, and whether the computer saves power. Widgets follow what they show only
 * while active, so nothing runs behind fullscreen windows, on a covered desktop or with the display off.
 */
export class Pace {
  private readonly listeners = new Set<() => void>();
  private shown = false;
  private savingPower = false;

  get active(): boolean {
    return this.shown;
  }

  get saving(): boolean {
    return this.savingPower;
  }

  set(active: boolean, saving: boolean): void {
    if (active === this.shown && saving === this.savingPower) return;
    this.shown = active;
    this.savingPower = saving;
    for (const listener of [...this.listeners]) listener();
  }

  watch(changed: () => void): () => void {
    this.listeners.add(changed);
    return () => this.listeners.delete(changed);
  }
}

export const STILL = new Pace();
