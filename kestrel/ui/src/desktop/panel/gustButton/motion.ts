import type St from 'gi://St';

import { glide, Spring } from '../../../shared/motion/motion.js';
import { GUST_CORNERS, GUST_PARTS, type GustPart } from './mark.js';

type Pose = 'resting' | 'hovered' | 'pressed';

const SWOOSH_TILT = -14;
const STAGGER = 30;
const REACH: Record<Pose, number> = { resting: 0, hovered: 0.06, pressed: -0.07 };
const SPRING = { resting: Spring.release, hovered: Spring.snappy, pressed: Spring.press };

export function followPointer(button: St.Button, pebble: St.Widget, icons: Record<GustPart, St.Icon>): void {
  let shown: Pose = 'resting';
  let moving = false;
  const wanted = (): Pose => button.pressed ? 'pressed' : button.hover ? 'hovered' : 'resting';
  const settle = () => {
    moving = false;
    move();
  };
  const move = () => {
    const pose = wanted();
    if (moving || pose === shown) return;
    shown = pose;
    moving = true;
    const offset = REACH[pose] * pebble.width;
    const last = GUST_PARTS.length - 1;
    GUST_PARTS.forEach((part, index) => {
      const [x, y] = GUST_CORNERS[part];
      const delay = pose === 'pressed' ? 0 : index * STAGGER;
      glide(icons[part], { translation_x: x * offset, translation_y: y * offset, delay, onComplete: index === last ? settle : undefined }, SPRING[pose]);
    });
    glide(icons.swoosh, { rotation_angle_z: pose === 'hovered' ? SWOOSH_TILT : 0 }, SPRING[pose]);
  };
  button.connect('notify::hover', move);
  button.connect('notify::pressed', move);
}
