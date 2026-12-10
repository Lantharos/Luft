import { anchored, type Rect } from '../../../monument/arrangement.js';
import { PLACES, type Place } from '../../look/places.js';

const center = ({ x, y, width, height }: Rect): [number, number] => [x + width / 2, y + height / 2];

/** The place whose spot for a part of this size is nearest to where the part is let go. */
export function landing(area: Rect, dropped: Rect): Place {
  const [x, y] = center(dropped);
  const distance = (place: Place) => {
    const [spotX, spotY] = center(anchored(place, dropped.width, dropped.height, area));
    return Math.hypot(spotX - x, spotY - y);
  };
  return PLACES.reduce((best, next) => (distance(next) < distance(best) ? next : best));
}
