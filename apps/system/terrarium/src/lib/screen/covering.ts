const COVERS = '.overlay:popover-open, .backdrop:popover-open';

/**
 * Calls `changed` whenever a dialog or menu starts or stops covering the
 * window. The window gives clicks over a native surface to the surface, so
 * the screen steps aside while something lies on top of it.
 */
export function followCovering(changed: (covered: boolean) => void) {
	let covered = false;
	const check = () => {
		const now = document.querySelector(COVERS) !== null;
		if (now === covered) return;
		covered = now;
		changed(now);
	};
	const watch = new MutationObserver(check);
	watch.observe(document.body, { childList: true, subtree: true });
	document.addEventListener('toggle', check, { capture: true });
	return () => {
		watch.disconnect();
		document.removeEventListener('toggle', check, { capture: true });
	};
}
