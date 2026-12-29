import { createMemo, type Accessor } from "@lantharos/adler";
import type { Browser } from "../model.ts";

const heading = 36;
export function grid(
  app: Pick<Browser, "files" | "sections" | "list">,
  columns: Accessor<number>,
  rowHeight: Accessor<number>,
) {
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
  function rows(top: number, bottom: number) {
    const row = rowHeight();
    const stride = columns();
    const ranges: { start: number; stop: number }[] = [];
    for (const group of layout().spans) {
      if (group.bottom <= top || group.origin >= bottom) continue;
      const start = Math.max(0, Math.floor((top - group.origin) / row)) * stride;
      const stop = Math.min(group.count, Math.ceil((bottom - group.origin) / row) * stride);
      if (start < stop) ranges.push({ start: group.offset + start, stop: group.offset + stop });
    }
    return ranges;
  }
  function visible(offset: number, height: number) {
    const files = app.files();
    return rows(offset, offset + height).flatMap(({ start, stop }) =>
      files.slice(start, stop).map((entry, i) => ({ entry, index: start + i })),
    );
  }
  function intersection(left: number, right: number, top: number, bottom: number, width: number) {
    const stride = columns();
    const cell = width / stride;
    const inset = app.list() ? 0 : 3;
    const first = Math.max(0, Math.floor((left + inset) / cell));
    const end = Math.min(stride, Math.ceil((right - inset) / cell));
    const ranges = end > first ? rows(top + inset * 2, bottom) : [];
    return {
      key: ranges.length ? [stride, first, end, ranges[0]!.start, ranges.at(-1)!.stop].join(":") : "",
      uris() {
        const files = app.files();
        const result: string[] = [];
        for (const { start, stop } of ranges) {
          for (let i = start; i < stop; i += stride) {
            for (let j = i + first; j < Math.min(i + end, stop); j++) result.push(files[j]!.uri);
          }
        }
        return result;
      },
    };
  }
  function labels(offset: number, height: number) {
    return layout().spans.filter((g) => g.key && g.top + heading > offset && g.top < offset + height);
  }
  return { height: () => layout().height, position, visible, labels, intersection };
}
