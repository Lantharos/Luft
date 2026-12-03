import Clutter from 'gi://Clutter';

export const PLACES = ['top-start', 'top-center', 'top-end', 'middle-start', 'middle-center', 'bottom-start', 'bottom-center'] as const;
export const PARTS = ['clock', 'widgets', 'signIn'] as const;

export type Place = (typeof PLACES)[number];
export type Part = (typeof PARTS)[number];
export type Places = Readonly<Record<Part, Place>>;

export const PLACE_KEYS: Record<Part, string> = {
  clock: 'lock-screen-clock-place',
  widgets: 'lock-screen-widgets-place',
  signIn: 'lock-screen-sign-in-place',
};

const SHARES = { top: 0, middle: 0.5, bottom: 1, start: 0, center: 0.5, end: 1 } as const;

/** How far along the screen a place sits, from 0 at the top or start to 1 at the bottom or end. */
export function shares(place: Place): [across: number, down: number] {
  const [row, column] = place.split('-') as [keyof typeof SHARES, keyof typeof SHARES];
  return [SHARES[column], SHARES[row]];
}

/** Moves a part to a place, trading places with the part that was there. */
export function moved(places: Places, part: Part, place: Place): Places {
  const holder = PARTS.find(other => other !== part && places[other] === place);
  return { ...places, [part]: place, ...holder ? { [holder]: places[part] } : {} };
}

const ALIGNMENTS = [Clutter.ActorAlign.START, Clutter.ActorAlign.CENTER, Clutter.ActorAlign.END];

/** How a part's own lines sit within it at a place: along its start, centered, or along its end. */
export const alignment = (place: Place): Clutter.ActorAlign => ALIGNMENTS[shares(place)[0] * 2];
