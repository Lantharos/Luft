import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { DAY_MS, formatter } from '../../core/format.js';
import { label, setText } from '../../core/text.js';

export const WEEKS = 6;

export interface Month {
  today: Date;
  /** The first day the grid shows, at the start of the week the month starts in. */
  start: Date;
  busy: ReadonlySet<number>;
}

const dayAt = (start: Date, index: number) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);

function dayCell() {
  const day = label('kestrel-widget-month-day', { x_align: Clutter.ActorAlign.CENTER });
  const dot = new St.Widget({ style_class: 'kestrel-widget-month-dot', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.END, opacity: 0 });
  const cell = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_align: Clutter.ActorAlign.CENTER });
  cell.add_child(day);
  cell.add_child(dot);
  const show = (date: Date, shown: boolean, { today, busy }: Month) => {
    setText(day, shown ? `${date.getDate()}` : '');
    const isToday = date.getTime() === today.getTime();
    day.style_class = `kestrel-widget-month-day${isToday ? ' today' : ''}`;
    dot.style_class = `kestrel-widget-month-dot${isToday ? ' today' : ''}`;
    dot.opacity = shown && busy.has(date.getTime()) ? 255 : 0;
  };
  return { cell, show };
}

/** Day names over `weeks` rows of days, from the first day a `Month` shows, or from the week of today. */
export function dayGrid(style: string, weeks: number, heads: boolean, expand: boolean) {
  const layout = new Clutter.GridLayout({ column_homogeneous: true, row_homogeneous: true });
  const actor = new St.Widget({ style_class: `kestrel-widget-month ${style}`, layout_manager: layout, x_expand: true, y_expand: expand });
  const names = Array.from({ length: 7 }, (_, index) => {
    const head = label('kestrel-widget-month-head', { x_align: Clutter.ActorAlign.CENTER, visible: heads });
    layout.attach(head, index, 0, 1, 1);
    return head;
  });
  const cells = Array.from({ length: weeks * 7 }, (_, index) => {
    const made = dayCell();
    layout.attach(made.cell, index % 7, Math.floor(index / 7) + 1, 1, 1);
    return made;
  });
  const show = (month: Month) => {
    const { today, start } = month;
    const first = weeks === WEEKS ? start : dayAt(start, Math.floor(Math.round((today.getTime() - start.getTime()) / DAY_MS) / 7) * 7);
    names.forEach((head, index) => setText(head, formatter({ weekday: 'narrow' }).format(dayAt(first, index))));
    const days = Math.round((new Date(today.getFullYear(), today.getMonth() + 1, 1).getTime() - new Date(today.getFullYear(), today.getMonth(), 1).getTime()) / DAY_MS);
    const lead = Math.round((new Date(today.getFullYear(), today.getMonth(), 1).getTime() - start.getTime()) / DAY_MS);
    const rows = weeks === WEEKS ? Math.ceil((lead + days) / 7) : weeks;
    cells.forEach(({ cell, show: showDay }, index) => {
      const date = dayAt(first, index);
      cell.visible = Math.floor(index / 7) < rows;
      showDay(date, weeks !== WEEKS || date.getMonth() === today.getMonth(), month);
    });
  };
  return { actor, show };
}
