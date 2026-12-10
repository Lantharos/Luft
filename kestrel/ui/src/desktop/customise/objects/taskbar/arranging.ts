import type Clutter from 'gi://Clutter';
import type St from 'gi://St';

import { elementTo, islandTo, mainEdge, moveBar, type Arrangement } from '../../../../../../../packages/web/ui/src/taskbar/arrangement/index';
import type { Monitor } from '../../../../core/stage/layout.js';
import { animateActor, Curve, Duration } from '../../../../shared/motion/motion.js';
import type { KestrelPanel } from '../../../panel/panel.js';
import type { PanelSet } from '../../../panel/panels.js';
import { taskbarArrangement } from '../../../panel/preferences/arrangement.js';
import type { Gesture } from '../../selection/selection.js';
import { Dragging, type Grip } from './drag.js';
import { Handles } from './handles.js';
import { ArrangeKeys } from './keys.js';
import { SpotTargets } from './targets.js';

/**
 * Moving what's on the picked taskbar: an island by the handle beside it to another spot, and anything in an island
 * to another island or a spot of its own. The spots light up while something's carried.
 */
export class Arranging {
  readonly handles: Handles;
  private targets: SpotTargets | null = null;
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
        return arranging.targets!.targets;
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

  show(on: boolean): void {
    this.unwatch?.();
    this.unwatch = null;
    this.targets?.actor.destroy();
    this.targets = null;
    if (!on) {
      this.keys.clear();
      this.handles.destroy();
      return;
    }
    this.targets = new SpotTargets(this.monitor, this.panel.screen);
    this.layer.insert_child_at_index(this.targets.actor, 0);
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
    return island ? { island } : this.dragging().elementAt(x, y);
  }

  private dragging(): Dragging {
    return new Dragging({
      panel: this.panel,
      targets: this.targets!,
      layer: this.layer,
      draft: () => this.draft(),
      islandTo: (arrangement, from, spot) => islandTo(arrangement, from, spot, this.joined),
      elementTo: (arrangement, element, spot, index) => elementTo(arrangement, element, spot, index, this.joined),
      preview: arrangement => taskbarArrangement.preview(arrangement),
    });
  }

  carry(grip: Grip, fromX: number, fromY: number): Gesture {
    const dragging = this.dragging();
    const targets = this.targets!.actor;
    dragging.press(grip, fromX, fromY);
    let lit = false;
    return {
      follow: (x, y) => {
        if (!lit) animateActor(targets, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
        lit = true;
        dragging.motion(x, y);
      },
      end: () => {
        dragging.release();
        animateActor(targets, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate });
        taskbarArrangement.save(taskbarArrangement.current);
        this.keys.focusGrip(grip);
      },
    };
  }

  key(event: Clutter.Event): boolean {
    return this.keys.press(event);
  }
}
