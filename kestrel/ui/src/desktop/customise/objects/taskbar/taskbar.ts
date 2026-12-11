import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { mainEdge, moveBar, type Edge } from '../../../../../../../packages/web/ui/src/taskbar/arrangement/index';
import type { Monitor } from '../../../../core/stage/layout.js';
import { t } from '../../../../shared/i18n/index.js';
import { glide } from '../../../../shared/motion/motion.js';
import { watchTaskbarShapes } from '../../../panel/islands/shapes.js';
import type { Island } from '../../../panel/islands/islandSet.js';
import type { PanelSet } from '../../../panel/panels.js';
import { taskbarArrangement } from '../../../panel/preferences/arrangement.js';
import { scaleFactor } from '../../../widgets/core/sizes.js';
import { deskBox } from '../../lift/lift.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import { Choices, column, footer, miniScreen, SCREEN, shape } from '../../pictures.js';
import { moreButton, textButton } from '../../rows.js';
import { areaOf, union, type At, type Beside, type Editable, type Gesture, type Options, type Outline, type Shown } from '../../selection/selection.js';
import type { Area } from '../../toolbar.js';
import { AppIconChoices } from './appIconChoices.js';
import { Arranging } from './arranging.js';

const SIZES = { min: 40, max: 56 };
const PILL = { long: 56, short: 10 };
const REACH = 8;
const SLIDE = 8;
const inward: Record<Edge, [number, number]> = { bottom: [0, -1], top: [0, 1], left: [1, 0], right: [-1, 0] };

type Style = 'bar' | 'floating' | 'separate';
type Look = 'glass' | 'solid' | 'transparent' | 'accent';

const { width: W, height: H } = SCREEN;
const STYLES: [Style, () => St.Widget[], string][] = [
  ['bar', () => [shape('kestrel-customise-mini-bar', 0, H - 7, W, 7)], 'customise-taskbar-bar'],
  ['floating', () => [shape('kestrel-customise-mini-bar kestrel-customise-mini-round', 8, H - 10, W - 16, 6)], 'customise-taskbar-floating'],
  ['separate', () => [shape('kestrel-customise-mini-bar kestrel-customise-mini-round', 6, H - 10, 22, 6), shape('kestrel-customise-mini-bar kestrel-customise-mini-round', W - 22, H - 10, 16, 6)], 'customise-taskbar-separate'],
];
const LOOKS: Record<Look, string> = {
  glass: 'customise-taskbar-glass', solid: 'customise-taskbar-solid', transparent: 'customise-taskbar-transparent', accent: 'customise-taskbar-accent',
};

const BAR = { x: 10, height: 9, icon: 5 };

function lookPicture(look: Look): St.Widget {
  const top = H - BAR.height - 4;
  const bar = look === 'transparent' ? [] : [shape(`kestrel-customise-mini-look-${look}`, BAR.x, top, W - BAR.x * 2, BAR.height)];
  const icons = [0, 1, 2].map(index => shape('kestrel-customise-mini-look-icon', W / 2 - 12 + index * 9, top + (BAR.height - BAR.icon) / 2, BAR.icon, BAR.icon));
  return miniScreen(...bar, ...icons);
}

const overlaps = (a: Area, b: Area) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * The taskbar: dragged to another edge by its background, made thicker or thinner by its handle, and shaped in its
 * options. What's on it is carried elsewhere on it, and once it's picked, its islands too.
 */
export class TaskbarEditable implements Editable {
  readonly cursor = Clutter.CursorType.GRAB;
  readonly handle = new St.Widget({ name: 'kestrel-customise-handle', reactive: true, layout_manager: new Clutter.BinLayout() });
  private readonly pill = new St.Widget({ style_class: 'kestrel-customise-grabber', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  private readonly settings = settingsOf(KESTREL);
  private readonly arranging: Arranging;
  private picked = false;

  constructor(private readonly panels: PanelSet, private readonly monitor: Monitor, layer: St.Widget, announcer: St.Widget,
    private readonly accent: () => string, private readonly more: () => void) {
    this.arranging = new Arranging(panels, monitor, layer, announcer);
    this.handle.add_child(this.pill);
    const unwatch = watchTaskbarShapes(() => this.placeHandle());
    this.handle.connect('destroy', unwatch);
    this.placeHandle();
  }

  get selected(): boolean {
    return this.picked;
  }

  private get edge(): Edge {
    return mainEdge(taskbarArrangement.current);
  }

  beside(area: Area): Beside | null {
    if (this.edge !== 'left' && this.edge !== 'right') return null;
    const bar = deskBox(this.panels.primary.actor);
    if (area.x + area.width <= bar.x || area.x >= bar.x + bar.width) return null;
    return { anchor: { ...area, x: bar.x, width: bar.width }, side: this.edge === 'left' ? 'right' : 'left' };
  }

  private island(at: At): Island {
    const islands = this.shownIslands();
    if (!at) return islands.find(island => island.elements.includes('dock')) ?? islands[0];
    const [x, y] = at;
    const away = ({ actor }: Island) => {
      const box = deskBox(actor);
      return Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
    };
    return islands.reduce((nearest, island) => away(island) < away(nearest) ? island : nearest);
  }

  anchor(at: At): Area {
    return deskBox(this.island(at).actor);
  }

  part(at: At): string {
    return this.island(at).elements.includes('dock') ? 'apps' : '';
  }

  private shownIslands(): Island[] {
    return this.panels.primary.islandSet.islands.filter(island => island.actor.mapped);
  }

  outlines(): Outline[] {
    return this.shownIslands()
      .map(island => ({ of: island.actor, radius: island.actor.get_theme_node().get_border_radius(St.Corner.TOPLEFT) / scaleFactor() }));
  }

  hit(x: number, y: number, source: Clutter.Actor | null): boolean {
    if (source === this.handle || (this.picked && this.arranging.handles.islandAt(x, y))) return true;
    const box = this.panels.primary.screen.joined ? deskBox(this.panels.primary.actor) : union(this.outlines().map(areaOf));
    return !!box && x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
  }

  show(shown: Shown): void {
    if (shown) this.pill.add_style_pseudo_class('hover');
    else this.pill.remove_style_pseudo_class('hover');
    if (this.picked !== (shown === 'selected')) {
      this.picked = shown === 'selected';
      this.arranging.show(this.picked);
    }
    this.placeHandle();
  }

  key(event: Clutter.Event): boolean {
    return this.arranging.key(event);
  }

  private bar(): Area {
    if (this.panels.primary.screen.joined) return deskBox(this.panels.primary.actor);
    const vertical = this.edge === 'left' || this.edge === 'right';
    const middle = vertical ? this.monitor.y + this.monitor.height / 2 : this.monitor.x + this.monitor.width / 2;
    const off = (box: Area) => Math.abs((vertical ? box.y + box.height / 2 : box.x + box.width / 2) - middle);
    const along = this.panels.primary.islandSet.islands.filter(island => island.edge === this.edge).map(island => deskBox(island.actor));
    return along.reduce((nearest, box) => off(box) < off(nearest) ? box : nearest);
  }

  private placeHandle(): void {
    const box = this.bar();
    const vertical = this.edge === 'left' || this.edge === 'right';
    const scale = scaleFactor();
    const [pillLong, pillShort] = [PILL.long * scale, PILL.short * scale];
    const [long, short] = [pillLong + 2 * REACH * scale, pillShort + 2 * REACH * scale];
    this.pill.set_size(vertical ? pillShort : pillLong, vertical ? pillLong : pillShort);
    this.handle.set_size(vertical ? short : long, vertical ? long : short);
    this.handle.set_cursor_type(vertical ? Clutter.CursorType.EW_RESIZE : Clutter.CursorType.NS_RESIZE);
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const position: Record<Edge, [number, number]> = {
      bottom: [middle.x - long / 2, box.y - short],
      top: [middle.x - long / 2, box.y + box.height],
      left: [box.x + box.width, middle.y - long / 2],
      right: [box.x - short, middle.y - long / 2],
    };
    const [x, y] = this.clearOfIslands(...position[this.edge], vertical);
    this.handle.set_position(Math.round(x), Math.round(y));
  }

  private clearOfIslands(x: number, y: number, vertical: boolean): [number, number] {
    const [width, height] = this.handle.get_size();
    const taken = this.arranging.handles.areas;
    const reach = vertical ? this.monitor.height : this.monitor.width;
    for (let away = 0; away < reach; away += SLIDE) {
      for (const along of [away, -away]) {
        const spot = { x: vertical ? x : x + along, y: vertical ? y + along : y, width, height };
        if (!taken.some(area => overlaps(area, spot))) return [spot.x, spot.y];
      }
    }
    return [x, y];
  }

  grab(x: number, y: number, source: Clutter.Actor | null): Gesture {
    if (source === this.handle) return this.resizing(x, y);
    const grip = this.arranging.gripAt(x, y);
    return grip ? this.arranging.carry(grip, x, y) : this.moving(x, y);
  }

  private resizing(fromX: number, fromY: number): Gesture {
    const size = this.settings.get_int('taskbar-size');
    const [ix, iy] = inward[this.edge];
    return {
      follow: (x, y) => {
        const wanted = Math.round(size + ((x - fromX) * ix + (y - fromY) * iy) / scaleFactor());
        const clamped = Math.max(SIZES.min, Math.min(SIZES.max, wanted));
        if (clamped !== this.settings.get_int('taskbar-size')) this.settings.set_int('taskbar-size', clamped);
      },
      end: () => {},
    };
  }

  private moving(fromX: number, fromY: number): Gesture {
    const panel = this.panels.primary.actor;
    const box = deskBox(panel);
    let travelling: Clutter.Clone | null = null;
    return {
      follow: (x, y) => {
        if (!travelling) {
          travelling = new Clutter.Clone({ source: panel, x: box.x, y: box.y, width: box.width, height: box.height });
          this.handle.get_parent()!.add_child(travelling);
          this.handle.opacity = 0;
          panel.opacity = 0;
        }
        travelling.set_translation(x - fromX, y - fromY, 0);
      },
      end: (x, y) => {
        this.handle.opacity = 255;
        const edge = this.nearestEdge(x, y);
        if (edge === this.edge) {
          panel.set_translation(travelling!.translation_x, travelling!.translation_y, 0);
          glide(panel, { translation_x: 0, translation_y: 0 });
        } else taskbarArrangement.save(moveBar(taskbarArrangement.current, edge));
        travelling!.destroy();
        panel.opacity = 255;
      },
    };
  }

  private nearestEdge(x: number, y: number): Edge {
    const { x: left, y: top, width, height } = this.monitor;
    const distances: [Edge, number][] = [['left', (x - left) / width], ['right', (left + width - x) / width], ['top', (y - top) / height], ['bottom', (top + height - y) / height]];
    return distances.reduce((nearest, next) => next[1] < nearest[1] ? next : nearest)[0];
  }

  options(at: At): Options {
    const styles = new Choices<Style>(STYLES.map(([style, drawn, name]) => [style, miniScreen(...drawn()), t(name)]),
      style => this.settings.set_string('taskbar-style', style));
    const looks = new Choices<Look>((Object.entries(LOOKS) as [Look, string][]).map(([look, name]) => [look, lookPicture(look), t(name)]),
      look => this.settings.set_string('taskbar-look', look));
    const icons = this.part(at) === 'apps' ? new AppIconChoices(this.accent) : null;
    const sync = () => {
      styles.sync(this.settings.get_string('taskbar-style') as Style);
      looks.sync(this.settings.get_string('taskbar-look') as Look);
      icons?.sync();
    };
    sync();
    const reset = textButton(t('customise-taskbar-reset'), () => this.arranging.resetToDefault());
    const rows = [styles.actor, looks.actor, ...icons ? [icons.actor] : [], footer(reset, moreButton(this.more))];
    return { actor: column(...rows), sync };
  }

  sync(): void {
    if (this.picked) this.arranging.show(true);
    this.placeHandle();
  }
}
