import { describe, expect, test } from 'bun:test';

import {
  completeArrangement, DEFAULT_ARRANGEMENT, gatherOn, joinedGroups, layBars, layIslands, mainEdge, joinElement, moveIsland,
  parseArrangement, presetArrangement, splitElement, spotTargets, stepElement, stepIsland, storeArrangement, swapEdges, type Arrangement, type BarFrame, type Edge, type Shape, type Spot,
} from './index.js';

const SCREEN = { width: 1440, height: 900 };
const frame = (edge: Edge, shape: Shape, thickness = 48, hides = false): BarFrame & { inset: number } => ({ edge, shape, thickness, margin: shape === 'bar' ? 0 : 8, hides, inset: 4 });
const ISLANDS = (['bottom', 'left', 'top', 'right'] as const).map(edge => frame(edge, 'separate'));
const sized = (spot: Spot, length: number, id: string = spot) => ({ id, spot, length });
const boxAt = (boxes: ReturnType<typeof layIslands>, spot: Spot) => boxes.find(box => box.spot === spot)!;
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('reading a stored arrangement', () => {
  test('keeps each element in the first island that names it and drops unknown spots and empty islands', () => {
    expect(parseArrangement([['bottom-center', ['gust', 'dock']], ['middle', ['tray']], ['top-end', ['dock', 'clock']], ['left-start', []]]))
      .toEqual([{ spot: 'bottom-center', elements: ['gust', 'dock'] }, { spot: 'top-end', elements: ['clock'] }]);
  });

  test('keeps islands that share a spot apart and in order', () => {
    expect(parseArrangement([['bottom-center', ['dock']], ['bottom-center', ['media/now-playing', 'dock']]]))
      .toEqual([{ spot: 'bottom-center', elements: ['dock'] }, { spot: 'bottom-center', elements: ['media/now-playing'] }]);
  });

  test('stores and reads back the same arrangement', () => {
    const arrangement: Arrangement = [{ spot: 'left-center', elements: ['gust', 'dock'] }, { spot: 'top-end', elements: ['tray', 'status', 'clock'] }];
    expect(parseArrangement(storeArrangement(arrangement))).toEqual(arrangement);
  });
});

describe('placing elements that are missing', () => {
  test('puts an extension element in front of the tray', () => {
    expect(completeArrangement(DEFAULT_ARRANGEMENT, ['media/now-playing'])[1].elements).toEqual(['media/now-playing', 'tray', 'status', 'clock']);
  });

  test('puts Start back in front of the dock wherever the dock went', () => {
    expect(completeArrangement([{ spot: 'left-center', elements: ['dock'] }], ['gust'])).toEqual([{ spot: 'left-center', elements: ['gust', 'dock'] }]);
  });

  test('gives an element with no neighbours left an island at its usual spot', () => {
    expect(completeArrangement([{ spot: 'top-center', elements: ['gust', 'dock'] }], ['clock'])).toContainEqual({ spot: 'bottom-end', elements: ['clock'] });
  });

  test('a preset keeps extension elements next to the tray', () => {
    const current = completeArrangement(DEFAULT_ARRANGEMENT, ['media/now-playing']);
    expect(presetArrangement('mac', current)).toContainEqual({ spot: 'top-end', elements: ['media/now-playing', 'tray', 'status', 'clock'] });
  });
});

describe('editing', () => {
  test('an island dropped beside another one shares its spot', () => {
    expect(moveIsland(DEFAULT_ARRANGEMENT, 'tray', { beside: 'dock', after: false })).toEqual([
      { spot: 'bottom-center', elements: ['tray', 'status', 'clock'] },
      { spot: 'bottom-center', elements: ['gust', 'dock'] },
    ]);
  });

  test('an element split off its island sits next to it', () => {
    expect(splitElement(DEFAULT_ARRANGEMENT, 'gust', { beside: 'dock', after: true })).toEqual([
      { spot: 'bottom-center', elements: ['dock'] },
      { spot: 'bottom-center', elements: ['gust'] },
      { spot: 'bottom-end', elements: ['tray', 'status', 'clock'] },
    ]);
  });

  test('joining the last element of an island to another removes the island it left', () => {
    const alone = splitElement(DEFAULT_ARRANGEMENT, 'gust', { spot: 'top-start' });
    expect(joinElement(alone, 'gust', 'dock', false)).toEqual(DEFAULT_ARRANGEMENT);
  });

  test('reorders an element inside its island', () => {
    expect(joinElement(DEFAULT_ARRANGEMENT, 'tray', 'clock', true)[1].elements).toEqual(['status', 'clock', 'tray']);
    expect(joinElement(DEFAULT_ARRANGEMENT, 'clock', 'tray', false)[1].elements).toEqual(['clock', 'tray', 'status']);
  });

  test('gathering everything on one edge keeps each group where it sits along the bar', () => {
    const groups = [{ spot: 'bottom-start', elements: ['gust'] }, { spot: 'bottom-center', elements: ['dock'] }, { spot: 'top-end', elements: ['clock'] }] as Arrangement;
    expect(gatherOn(groups, 'left')).toEqual([
      { spot: 'left-start', elements: ['gust'] },
      { spot: 'left-center', elements: ['dock'] },
      { spot: 'left-end', elements: ['clock'] },
    ]);
  });

  test('a bar joined from islands on several edges runs along the dock and puts its own edge first', () => {
    const arrangement: Arrangement = [{ spot: 'top-end', elements: ['clock'] }, { spot: 'left-center', elements: ['dock'] }, { spot: 'left-end', elements: ['tray'] }];
    expect(mainEdge(arrangement)).toBe('left');
    expect(joinedGroups(arrangement, 'left')).toEqual({ start: [], center: ['dock'], end: ['tray', 'clock'] });
  });
});

describe('bars on several edges', () => {
  test('moving a bar onto an edge that has one trades their places', () => {
    const arrangement: Arrangement = [{ spot: 'bottom-center', elements: ['dock'] }, { spot: 'top-end', elements: ['clock'] }, { spot: 'left-start', elements: ['gust'] }];
    expect(swapEdges(arrangement, 'bottom', 'top')).toEqual([
      { spot: 'bottom-end', elements: ['clock'] },
      { spot: 'left-start', elements: ['gust'] },
      { spot: 'top-center', elements: ['dock'] },
    ]);
  });

  test('a bar on the side fits between full bars at the top and bottom', () => {
    const { bands } = layBars([], [frame('left', 'floating'), frame('top', 'bar', 30), frame('bottom', 'bar')], SCREEN);
    expect(bands.find(({ edge }) => edge === 'left')).toMatchObject({ x: 8, y: 38, width: 48, height: 900 - 38 - 48 - 8 });
    expect(bands.find(({ edge }) => edge === 'top')).toMatchObject({ x: 0, y: 0, width: 1440, height: 30 });
  });

  test('a bar that stays leaves no gap for one that hides', () => {
    const { bands } = layBars([], [frame('left', 'bar'), frame('top', 'bar', 30, true)], SCREEN);
    expect(bands.find(({ edge }) => edge === 'left')).toMatchObject({ y: 0, height: 900 });
  });

  test('a bar that hides slides in beside one that stays', () => {
    const { bands } = layBars([], [frame('left', 'bar'), frame('bottom', 'floating', 48, true)], SCREEN);
    expect(bands.find(({ edge }) => edge === 'bottom')).toMatchObject({ x: 48 + 8, width: 1440 - 48 - 8 - 8 });
  });

  test('islands keep clear of a full bar at the side', () => {
    const { islands } = layBars([sized('top-start', 100)], [frame('left', 'bar'), frame('top', 'separate')], SCREEN);
    expect(boxAt(islands, 'top-start')).toMatchObject({ x: 48 + 8, y: 8 });
  });
});

describe('laying out separate islands', () => {
  test('puts islands at the start, middle and end of an edge, a margin from the screen', () => {
    const boxes = layIslands([sized('bottom-start', 100), sized('bottom-center', 300), sized('bottom-end', 200)], ISLANDS, SCREEN);
    expect(boxAt(boxes, 'bottom-start')).toMatchObject({ x: 8, y: 900 - 8 - 48, width: 100, height: 48 });
    expect(boxAt(boxes, 'bottom-center').x).toBe((1440 - 300) / 2);
    expect(boxAt(boxes, 'bottom-end').x).toBe(1440 - 8 - 200);
  });

  test('keeps a long middle island clear of the islands at the ends', () => {
    const boxes = layIslands([sized('bottom-start', 500), sized('bottom-center', 600)], ISLANDS, SCREEN);
    expect(boxAt(boxes, 'bottom-center').x).toBe(8 + 500 + 8);
  });

  test('islands at one spot sit side by side with a gap, centred together', () => {
    const boxes = layIslands([sized('bottom-center', 300, 'dock'), sized('bottom-center', 0, 'tray'), sized('bottom-center', 100, 'media/now-playing'), sized('bottom-end', 200, 'status'), sized('bottom-end', 50, 'clock')], ISLANDS, SCREEN);
    const at = (id: string) => boxes.find(box => box.id === id)!.x;
    expect(at('dock')).toBe((1440 - 408) / 2);
    expect(at('media/now-playing')).toBe(at('dock') + 308);
    expect(at('clock')).toBe(1440 - 8 - 50);
    expect(at('status')).toBe(at('clock') - 208);
  });

  test('an island on the side moves up out of a corner the bottom already fills', () => {
    const boxes = layIslands([sized('bottom-end', 200), sized('right-end', 150)], ISLANDS, SCREEN);
    const bottom = boxAt(boxes, 'bottom-end');
    const side = boxAt(boxes, 'right-end');
    expect(overlap(bottom, side)).toBe(false);
    expect(side.y + side.height).toBe(bottom.y - 8);
    expect(side.x).toBe(1440 - 8 - 48);
  });

  test('islands in the same corner with nothing in each other\'s way stay where they are', () => {
    const boxes = layIslands([sized('bottom-center', 400), sized('left-end', 150)], ISLANDS, SCREEN);
    expect(boxAt(boxes, 'left-end').y + 150).toBe(900 - 8);
  });

  test('a long side dock that would reach into a filled corner stays centred in the room left', () => {
    const boxes = layIslands([sized('left-center', 800), sized('top-start', 100)], ISLANDS, SCREEN);
    const side = boxAt(boxes, 'left-center');
    expect(overlap(side, boxAt(boxes, 'top-start'))).toBe(false);
    expect(side.y).toBe((8 + 48 + 8 + 900 - 8 - 800) / 2);
  });
});

describe('arranging with the arrow keys', () => {
  const targets = spotTargets(48, 8, 144, SCREEN);
  const stepping = (shape: Shape, rightToLeft = false) => ({ targets, rightToLeft, separate: () => shape === 'separate' });

  test('Up moves an island at the bottom to the top', () => {
    expect(stepIsland(DEFAULT_ARRANGEMENT, 'dock', [0, -1], targets)).toContainEqual({ spot: 'top-center', elements: ['gust', 'dock'] });
  });

  test('Right moves an island next to the one at the next spot, then past it', () => {
    const beside = stepIsland(DEFAULT_ARRANGEMENT, 'dock', [1, 0], targets);
    expect(beside).toEqual([{ spot: 'bottom-end', elements: ['gust', 'dock'] }, { spot: 'bottom-end', elements: ['tray', 'status', 'clock'] }]);
    expect(stepIsland(beside, 'dock', [1, 0], targets)).toEqual([beside[1], beside[0]]);
  });

  test('Left and Right move an element along its island', () => {
    expect(stepElement(DEFAULT_ARRANGEMENT, 'status', [1, 0], stepping('separate'))[1].elements).toEqual(['tray', 'clock', 'status']);
    expect(stepElement(DEFAULT_ARRANGEMENT, 'status', [1, 0], stepping('separate', true))[1].elements).toEqual(['status', 'tray', 'clock']);
  });

  test('past the end of its island, an element gets one of its own before it joins the next', () => {
    const alone = stepElement(DEFAULT_ARRANGEMENT, 'dock', [1, 0], stepping('separate'));
    expect(alone.slice(0, 2)).toEqual([{ spot: 'bottom-center', elements: ['gust'] }, { spot: 'bottom-center', elements: ['dock'] }]);
    const over = stepElement(alone, 'dock', [1, 0], stepping('separate'));
    expect(over.slice(1)).toEqual([{ spot: 'bottom-end', elements: ['dock'] }, { spot: 'bottom-end', elements: ['tray', 'status', 'clock'] }]);
    expect(stepElement(over, 'dock', [1, 0], stepping('separate'))[1].elements).toEqual(['dock', 'tray', 'status', 'clock']);
  });

  test('on a joined bar, an element goes straight to the next spot that way', () => {
    expect(stepElement(DEFAULT_ARRANGEMENT, 'gust', [-1, 0], stepping('bar'))).toContainEqual({ spot: 'bottom-start', elements: ['gust'] });
    expect(stepElement(DEFAULT_ARRANGEMENT, 'dock', [1, 0], stepping('bar'))[1].elements).toEqual(['dock', 'tray', 'status', 'clock']);
  });
});
