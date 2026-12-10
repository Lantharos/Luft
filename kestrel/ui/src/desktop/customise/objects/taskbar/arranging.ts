import type Clutter from 'gi://Clutter';
import type St from 'gi://St';

import { elementTo, islandTo, mainEdge, moveBar, type Arrangement } from '../../../../../../../packages/web/ui/src/taskbar/arrangement/index';
import type { Monitor } from '../../../../core/stage/layout.js';
import { animateActor, Curve, Duration } from '../../../../shared/motion/motion.js';
import type { KestrelPanel } from '../../../panel/panel.js';
import type { PanelSet } from '../../../panel/panels.js';
import { taskbarArrangement } from '../../../panel/preferences/arrangement.js';
import type { Gesture } from '../../selection/selection.js';
import { Dragging, elementAt, type Grip } from './drag.js';
import { Handles } from './handles.js';
import { ArrangeKeys } from './keys.js';
import { SpotTargets, spotsOn } from './targets.js';

/**
 * Moving what's on the taskbar: anything in an island to another island or a spot of its own, and, once the taskbar
 * is picked, an island by the handle beside it to another spot. The spots light up while something's carried.
 */
export class Arranging {
  readonly handles: Handles;
  private readonly keys: ArrangeKeys;
  private unwatch: (() => void) | null = null;

  constructor(private readonly panels: PanelSet, private readonly monitor: Monitor, private readonly layer: St.Widget, announcer: St.Widget) {
    this.handles = new Handles(layer);
    const arranging = this;
    this.keys = new ArrangeKeys({
      get panel() {
        return arranging.panel;
      },
      handles: this.handles,
      get spots() {
        return spotsOn(monitor, arranging.panel.screen);
      },
      get joined() {
        return arranging.joined;
      },
      announcer,
      draft: () => this.draft(),
      save: arrangement => taskbarArrangement.save(arrangement),
    });
  }

  private get panel(): KestrelPanel {
    return this.panels.primary;
  }

  private get joined(): boolean {
    return this.panel.screen.joined;
  }

  private draft(): Arrangement {
    return this.joined ? moveBar(taskbarArrangement.current, this.panel.screen.edge) : taskbarArrangement.current;
  }

  private get shown(): boolean {
    return this.unwatch !== null;
  }

  show(on: boolean): void {
    this.unwatch?.();
    this.unwatch = null;
    if (!on) {
      this.keys.clear();
      this.handles.destroy();
      return;
    }
    this.unwatch = taskbarArrangement.watch(() => {
      this.handles.sync(this.panel.islandSet.islands);
      this.keys.refocus();
    });
    this.handles.sync(this.panel.islandSet.islands);
  }

  resetToDefault(): void {
    const arrangement = taskbarArrangement.defaultArrangement;
    taskbarArrangement.save(this.joined ? moveBar(arrangement, mainEdge(arrangement)) : arrangement);
  }

  gripAt(x: number, y: number): Grip | null {
    const island = this.handles.islandAt(x, y);
    return island ? { island } : elementAt(this.panel, x, y);
  }

  private dragging(targets: SpotTargets): Dragging {
    return new Dragging({
      panel: this.panel,
      targets,
      layer: this.layer,
      draft: () => this.draft(),
      islandTo: (arrangement, from, spot) => islandTo(arrangement, from, spot, this.joined),
      elementTo: (arrangement, element, spot, index) => elementTo(arrangement, element, spot, index, this.joined),
      preview: arrangement => taskbarArrangement.preview(arrangement),
    });
  }

  carry(grip: Grip, fromX: number, fromY: number): Gesture {
    let carried: { spots: SpotTargets; dragging: Dragging } | null = null;
    const lift = () => {
      const spots = new SpotTargets(this.monitor, this.panel.screen);
      this.layer.insert_child_at_index(spots.actor, 0);
      animateActor(spots.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
      const dragging = this.dragging(spots);
      dragging.press(grip, fromX, fromY);
      return { spots, dragging };
    };
    return {
      follow: (x, y) => {
        carried ??= lift();
        carried.dragging.motion(x, y);
      },
      end: () => {
        const { spots, dragging } = carried!;
        dragging.release();
        animateActor(spots.actor, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate, onComplete: () => spots.actor.destroy() });
        taskbarArrangement.save(taskbarArrangement.current);
        if (this.shown) this.keys.focusGrip(grip);
      },
    };
  }

  key(event: Clutter.Event): boolean {
    return this.keys.press(event);
  }
}
