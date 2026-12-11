import { machines } from '#lib/state/machines.svelte.js';

const MOVES: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

/** Moves the selection through the sidebar with the arrow keys. */
export function step(event: KeyboardEvent) {
	const move = MOVES[event.key];
	const list = machines.ordered;
	if (!move) return;
	event.preventDefault();
	const at = list.findIndex((machine) => machine.id === machines.selected?.id);
	const next = list[Math.min(list.length - 1, Math.max(0, at + move))];
	machines.select(next.id);
	document.querySelector<HTMLElement>(`[data-machine="${CSS.escape(next.id)}"]`)?.focus();
}
