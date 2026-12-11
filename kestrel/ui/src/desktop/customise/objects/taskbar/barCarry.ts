import Clutter from 'gi://Clutter';

import { mainEdge, moveBar, type Arrangement, type Edge } from '../../../../../../../packages/web/ui/src/taskbar/arrangement/index';
import { animateActor, Curve, Duration } from '../../../../shared/motion/motion.js';
import { taskbarArrangement } from '../../../panel/preferences/arrangement.js';
import { deskBox } from '../../lift/lift.js';
import type { Gesture } from '../../selection/selection.js';

const CARRIED_OPACITY = 150;
const STICKINESS = 0.1;

/**
 * Carrying the whole taskbar to another edge: a see-through copy follows the pointer while the taskbar itself shows
 * where it would land, moving to another edge once the pointer is clearly closer to it.
 */
export function carryBar(panel: Clutter.Actor, handle: Clutter.Actor, distances: (x: number, y: number) => [Edge, number][],
  fromX: number, fromY: number): Gesture {
  const origin: Arrangement = taskbarArrangement.current;
  const box = deskBox(panel);
  const grabbed = [(fromX - box.x) / box.width, (fromY - box.y) / box.height];
  let copy: Clutter.Clone | null = null;
  let aimed = mainEdge(origin);
  return {
    follow: (x, y) => {
      if (!copy) {
        copy = new Clutter.Clone({ source: panel, opacity: CARRIED_OPACITY });
        handle.get_parent()!.add_child(copy);
        handle.opacity = 0;
      }
      const [width, height] = copy.get_size();
      copy.set_position(Math.round(x - grabbed[0] * width), Math.round(y - grabbed[1] * height));
      const [edge] = distances(x, y).map(([edge, distance]): [Edge, number] => [edge, edge === aimed ? distance - STICKINESS : distance])
        .reduce((nearest, next) => next[1] < nearest[1] ? next : nearest);
      if (edge === aimed) return;
      aimed = edge;
      taskbarArrangement.preview(moveBar(origin, edge));
    },
    end: () => {
      taskbarArrangement.save(taskbarArrangement.current);
      handle.opacity = 255;
      const carried = copy!;
      animateActor(carried, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate, onStopped: () => carried.destroy() });
    },
  };
}
