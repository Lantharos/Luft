export class Selection {
  private readonly ids = new Set<string>();
  private anchor: string | null = null;

  constructor(private readonly changed: () => void) {}

  has(id: string): boolean {
    return this.ids.has(id);
  }

  get all(): string[] {
    return [...this.ids];
  }

  get size(): number {
    return this.ids.size;
  }

  private replace(ids: Iterable<string>, anchor: string | null): void {
    this.ids.clear();
    for (const id of ids) this.ids.add(id);
    this.anchor = anchor;
    this.changed();
  }

  only(id: string): void {
    this.replace([id], id);
  }

  set(ids: Iterable<string>): void {
    this.replace(ids, this.anchor);
  }

  clear(): void {
    if (this.ids.size) this.replace([], null);
  }

  toggle(id: string): void {
    if (this.ids.has(id)) this.ids.delete(id);
    else this.ids.add(id);
    this.anchor = id;
    this.changed();
  }

  extend(id: string, order: readonly string[]): void {
    const from = order.indexOf(this.anchor ?? id);
    const to = order.indexOf(id);
    this.replace(order.slice(Math.min(from, to), Math.max(from, to) + 1), this.anchor ?? id);
  }

  retain(present: ReadonlySet<string>): void {
    const kept = this.all.filter(id => present.has(id));
    if (kept.length !== this.ids.size) this.replace(kept, this.anchor && present.has(this.anchor) ? this.anchor : null);
  }
}
