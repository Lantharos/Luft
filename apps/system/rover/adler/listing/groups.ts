import { createMemo, type Accessor } from "@lantharos/adler";
import type { Browser } from "../model.ts";

const heading = 36;
export function grid(app: Browser, columns: Accessor<number>, rowHeight: Accessor<number>) {
  const layout = createMemo(() => {
    const groups = app.sections();
    const columnsPerRow = columns(),
      row = rowHeight();
    let y = 0,
      start = 0;
    const spans = (groups ?? [{ key: "", label: "", count: app.files().length }]).map((group) => {
      const top = y;
      if (groups) y += heading;
      const origin = y;
      y += Math.ceil(group.count / columnsPerRow) * row;
      const offset = start;
      start += group.count;
      return { ...group, top, origin, bottom: y, offset };
    });
    return { spans, height: y };
  });
  function position(index: number) {
    const spans = layout().spans;
    const group = spans.find((s) => index < s.offset + s.count)!;
    const local = index - group.offset;
    return { top: group.origin + Math.floor(local / columns()) * rowHeight(), column: local % columns() };
  }
  function visible(offset: number, height: number) {
    const row = rowHeight(),
      perRow = columns(),
      files = app.files(),
      end = offset + height;
    return layout().spans.flatMap((group) => {
      if (group.bottom <= offset || group.origin >= end) return [];
      const first = group.offset + Math.max(0, Math.floor((offset - group.origin) / row)) * perRow;
      const last = group.offset + Math.min(group.count, Math.ceil((end - group.origin) / row) * perRow);
      return files.slice(first, last).map((entry, i) => ({ entry, index: first + i }));
    });
  }
  function labels(offset: number, height: number) {
    return layout().spans.filter((g) => g.key && g.top + heading > offset && g.top < offset + height);
  }
  return { height: () => layout().height, position, visible, labels };
}
