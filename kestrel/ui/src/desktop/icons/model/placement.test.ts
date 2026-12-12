import { describe, expect, test } from 'bun:test';

import { arrangeFree, arrangeGrid, ONE_CELL, overlaps, placedRect, settle, type Layout } from './placement.js';
import { Places } from './places.js';

const layout: Layout = {
  areas: [{ x: 0, y: 0, width: 220, height: 220 }, { x: 220, y: 0, width: 120, height: 120 }],
  frames: [{ x: 10, y: 10, columns: 2, rows: 2, cell: { width: 100, height: 100 } }, { x: 10, y: 10, columns: 1, rows: 1, cell: { width: 100, height: 100 } }],
  rightToLeft: false,
  blocked: [],
};
const icons = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `${index}`, span: ONE_CELL }));

describe('the grid', () => {
  test('fills each display column by column, then the next display', () => {
    const spots = arrangeGrid(layout, icons(5), new Map());
    expect([...spots.values()]).toEqual([
      { area: 0, x: 10, y: 10 }, { area: 0, x: 10, y: 110 }, { area: 0, x: 110, y: 10 }, { area: 0, x: 110, y: 110 },
      { area: 1, x: 10, y: 10 },
    ]);
  });

  test('starts from the right edge in right-to-left languages', () => {
    expect(arrangeGrid({ ...layout, rightToLeft: true }, icons(1), new Map()).get('0')).toEqual({ area: 0, x: 110, y: 10 });
  });

  test('keeps every cell a larger item covers to itself', () => {
    const spots = arrangeGrid(layout, [{ id: 'wide', span: { columns: 2, rows: 1 } }, ...icons(2)], new Map());
    expect(spots.get('wide')).toEqual({ area: 0, x: 10, y: 10 });
    expect(spots.get('0')).toEqual({ area: 0, x: 10, y: 110 });
    expect(spots.get('1')).toEqual({ area: 0, x: 110, y: 110 });
  });

  test('leaves the cells under widgets free', () => {
    const spots = arrangeGrid({ ...layout, blocked: [{ x: 0, y: 0, width: 110, height: 220 }] }, icons(2), new Map());
    expect([...spots.values()]).toEqual([{ area: 0, x: 110, y: 10 }, { area: 0, x: 110, y: 110 }]);
  });

  test('snaps a dropped item to the nearest free cell', () => {
    const spots = arrangeGrid(layout, icons(2), new Map([['0', { area: 0, x: 95, y: 120 }], ['1', { area: 0, x: 100, y: 100 }]]));
    expect(spots.get('0')).toEqual({ area: 0, x: 110, y: 110 });
    expect(spots.get('1')).not.toEqual(spots.get('0'));
  });
});

describe('free placement', () => {
  test('keeps dragged items where they were and fills the gaps around them', () => {
    const roomy = { ...layout, areas: [{ x: 0, y: 0, width: 420, height: 420 }], frames: [{ x: 10, y: 10, columns: 4, rows: 4, cell: { width: 100, height: 100 } }] };
    const spots = arrangeFree(roomy, icons(3), new Map([['1', { area: 0, x: 15, y: 15 }]]));
    expect(spots.get('1')).toEqual({ area: 0, x: 15, y: 15 });
    const rects = [...spots.values()].map(spot => placedRect(roomy, spot, ONE_CELL));
    for (const [index, rect] of rects.entries())
      for (const other of rects.slice(index + 1)) expect(overlaps(rect, other)).toBe(false);
  });

  test('moves a drop off the icons it would cover, as little as it can', () => {
    const taken = [placedRect(layout, { area: 0, x: 10, y: 10 }, ONE_CELL)];
    const spot = settle(layout, { area: 0, x: 40, y: 10 }, ONE_CELL, taken);
    expect(overlaps(placedRect(layout, spot, ONE_CELL), taken[0])).toBe(false);
    expect(spot).toEqual({ area: 0, x: 110, y: 10 });
  });
});

describe('remembered places', () => {
  const store = () => {
    let value = '{}';
    return { get_string: () => value, set_string: (_key: 'places', next: string) => { value = next; return true; } };
  };
  const laptop = { connector: 'eDP-1', width: 1000, height: 500 };

  test('are kept for each display and resolution', () => {
    const places = new Places(store());
    places.remember([laptop], new Map([['a', { area: 0, x: 100, y: 50 }]]), new Set(['a']));
    expect(places.saved([laptop]).get('a')).toEqual({ area: 0, x: 100, y: 50 });
    expect(places.saved([{ connector: 'HDMI-1', width: 1000, height: 500 }]).size).toBe(0);
  });

  test('scale to a resolution the display had no places for', () => {
    const places = new Places(store());
    places.remember([laptop], new Map([['a', { area: 0, x: 100, y: 50 }]]), new Set(['a']));
    expect(places.saved([{ ...laptop, width: 2000, height: 1000 }]).get('a')).toEqual({ area: 0, x: 200, y: 100 });
  });

  test('forget items that are gone and follow renames', () => {
    const places = new Places(store());
    places.remember([laptop], new Map([['a', { area: 0, x: 1, y: 1 }], ['b', { area: 0, x: 2, y: 2 }]]), new Set(['a', 'b']));
    places.rename('a', 'c');
    places.remember([laptop], new Map(), new Set(['c']));
    expect([...places.saved([laptop]).keys()]).toEqual(['c']);
  });
});
