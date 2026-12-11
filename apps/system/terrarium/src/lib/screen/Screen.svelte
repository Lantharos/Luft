<script lang="ts">
	import { NativeSurface } from '@lantharos/sabine';
	import { t } from '@luft/i18n';
	import { topLayer } from '@luft/ui';
	import { commands, events, type Cursor, type DisplayChange } from '#lib/bindings.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import { followCovering } from './covering';
	import { fitting } from './live';

	interface Props {
		machine: string;
		frame: { width: number; height: number };
		onsize: (width: number, height: number) => void;
	}

	let { machine, frame, onsize }: Props = $props();

	const HINT_MS = 2600;
	const FIT_DELAY_MS = 250;

	let element = $state<HTMLDivElement>();
	let guest = $state({ width: 0, height: 0 });
	let picture = $state.raw<Cursor | null>(null);
	let pointer = $state({ x: 0, y: 0, shown: true });
	let absolute = $state(true);
	let hinting = $state(false);
	let box = $state.raw<DOMRect | null>(null);
	let shown = $state<string | null>(null);
	let covered = $state(false);

	let resolution = $derived(box && guest.width ? guest.width / box.width : 1);
	let cursor = $derived.by(() => {
		if (!pointer.shown || !absolute) return 'none';
		if (!picture) return 'default';
		const at = (hot: number) => Math.round(hot / resolution);
		return `-webkit-image-set(url("${picture.picture}") ${resolution}x) ${at(picture.hotX)} ${at(picture.hotY)}, default`;
	});

	function changed(change: DisplayChange) {
		if (change.kind === 'size') {
			guest = { width: change.width, height: change.height };
			onsize(change.width, change.height);
		} else if (change.kind === 'cursor') {
			picture = change;
		} else if (change.kind === 'pointer') {
			pointer = { x: change.x, y: change.y, shown: change.shown };
		} else if (change.kind === 'absolute') {
			absolute = change.absolute;
		}
	}

	$effect(() => {
		if (!element) return;
		const placed = element;
		let created: NativeSurface | null = null;
		let gone = false;
		let hint: ReturnType<typeof setTimeout> | undefined;
		const display = crypto.randomUUID();
		const stop = events.display((event) => {
			if (event.display === display) changed(event.change);
		});
		const focused = () => {
			if (!absolute) void created?.lockPointer();
			hinting = true;
			clearTimeout(hint);
			hint = setTimeout(() => (hinting = false), HINT_MS);
		};
		NativeSurface.create(placed, { input: true, inhibitShortcuts: true, cutout: document.body }).then(async (made) => {
			if (gone) return made.destroy();
			created = made;
			made.addEventListener('focus', focused);
			made.addEventListener('blur', () => (hinting = false));
			shown = display;
			await machines.run(() => commands.show({ surface: made.id, display, machine }));
		}, machines.notices.fail);
		const watch = new ResizeObserver(() => (box = placed.getBoundingClientRect()));
		watch.observe(placed);
		const stopCovering = followCovering((now) => {
			covered = now;
			if (now) {
				void created?.blur();
				created?.detach();
			}
			else created?.attach(placed, { cutout: document.body });
		});
		return () => {
			gone = true;
			stop();
			stopCovering();
			watch.disconnect();
			clearTimeout(hint);
			created?.destroy();
			shown = null;
		};
	});

	$effect(() => {
		if (!shown || !frame.width) return;
		const display = shown;
		const size = fitting(frame.width, frame.height, devicePixelRatio);
		const timer = setTimeout(() => void commands.fit({ display, ...size }), FIT_DELAY_MS);
		return () => clearTimeout(timer);
	});
</script>

<div
	bind:this={element}
	class="screen"
	style:cursor
	style:background-image={covered && machines.pictures.has(machine) ? `url("${machines.pictures.get(machine)}")` : undefined}
	role="application"
	aria-label={t('terrarium-screen')}
></div>

{#if hinting && box}
	<p class="hint" style:left="{box.left + box.width / 2}px" style:top="{box.top + 14}px" {@attach topLayer}>{t('terrarium-release-hint')}</p>
{/if}

{#if !absolute && pointer.shown && picture && box && guest.width}
	<img
		class="pointer"
		src={picture.picture}
		alt=""
		style:left="{box.left + (pointer.x - picture.hotX) / resolution}px"
		style:top="{box.top + (pointer.y - picture.hotY) / resolution}px"
		style:width="{picture.width / resolution}px"
		{@attach topLayer}
	/>
{/if}

<style>
	.screen {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: center / cover;
	}

	.hint {
		position: fixed;
		inset: auto;
		margin: 0;
		translate: -50% 0;
		border: 0;
		border-radius: var(--radius-pill);
		padding: 6px 14px;
		background: rgba(18, 18, 17, 0.78);
		color: rgba(255, 255, 255, 0.92);
		font-size: 13px;
		backdrop-filter: blur(18px);
		pointer-events: none;
	}

	.pointer {
		position: fixed;
		inset: auto;
		margin: 0;
		border: 0;
		padding: 0;
		background: none;
		pointer-events: none;
	}
</style>
