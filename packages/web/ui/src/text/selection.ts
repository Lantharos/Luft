export function dropStraySelection(event: PointerEvent) {
	const selection = document.getSelection();
	if (!selection || selection.isCollapsed || selection.anchorNode?.parentElement?.closest('[contenteditable]')) return;
	if (event.target instanceof Element && event.target.closest('[data-selectable]')) return;
	selection.removeAllRanges();
}
