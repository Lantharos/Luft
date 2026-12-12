export function useTicker(seconds: () => boolean) {
	let now = $state(Date.now());

	$effect(() => {
		const step = seconds() ? 1000 : 60_000;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const tick = () => {
			now = Date.now();
			if (!document.hidden) timer = setTimeout(tick, step - (now % step));
		};
		const onVisibility = () => {
			clearTimeout(timer);
			if (!document.hidden) tick();
		};
		tick();
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	return {
		get now() {
			return now;
		}
	};
}
