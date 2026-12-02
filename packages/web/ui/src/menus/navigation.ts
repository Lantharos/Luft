const ITEMS = '[role^="menuitem"]:not(:disabled)';

export function itemsOf(menu: HTMLElement): HTMLElement[] {
	return [...menu.querySelectorAll<HTMLElement>(ITEMS)].filter((item) => item.closest('[role="menu"]') === menu);
}

export function moveFocus(event: KeyboardEvent, menu: HTMLElement) {
	const items = itemsOf(menu);
	const current = items.indexOf(document.activeElement as HTMLElement);
	const steps: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current < 0 ? -1 : current - 1, Home: 0, End: -1 };
	if (!(event.key in steps) || !items.length) return;
	event.preventDefault();
	event.stopPropagation();
	items.at(steps[event.key] % items.length)!.focus();
}
