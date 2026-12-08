import type Shell from 'gi://Shell';

type Listener = () => void;

/** Apps with an alert up on its own, which the taskbar lists even when they have no window open. */
class AlertingApps {
  private readonly focusers = new Map<Shell.App, () => void>();
  private readonly listeners = new Set<Listener>();

  get apps(): Shell.App[] {
    return [...this.focusers.keys()];
  }

  add(app: Shell.App, focus: () => void): void {
    this.focusers.set(app, focus);
    this.changed();
  }

  remove(app: Shell.App): void {
    if (this.focusers.delete(app)) this.changed();
  }

  focus(app: Shell.App): boolean {
    const focus = this.focusers.get(app);
    focus?.();
    return !!focus;
  }

  watch(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }
}

export const alertingApps = new AlertingApps();
