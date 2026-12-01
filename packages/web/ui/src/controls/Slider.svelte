<script lang="ts">
	import { Stretch } from '../motion/feedback';

	interface Props {
		value: number;
		min?: number;
		max?: number;
		step?: number;
		label: string;
		disabled?: boolean;
		format?: (value: number) => string;
		detents?: number[];
		oninput?: (value: number) => void;
		onchange: (value: number) => void;
	}

	let { value, min = 0, max = 1, step = 0.01, label, disabled = false, format, detents = [], oninput, onchange }: Props = $props();

	const THUMB = 20;
	const DETENT_PULL = 6;

	let track = $state<HTMLDivElement>();
	let dragging = $state(false);
	let draft = $state<number | null>(null);

	const fractionOf = (at: number) => (max === min ? 0 : (at - min) / (max - min));

	let current = $derived(draft ?? value);
	let fraction = $derived(fractionOf(current));

	let stretch: Stretch | undefined;
	let shown: number | undefined;
	let pointerX = 0;

	$effect(() => {
		if (shown !== undefined && shown !== fraction && !dragging) stretch?.travel();
		shown = fraction;
	});

	function snap(raw: number) {
		const stepped = Math.round((raw - min) / step) * step + min;
		return Math.min(max, Math.max(min, Number(stepped.toFixed(6))));
	}

	function fromPointer(event: PointerEvent) {
		const box = track!.getBoundingClientRect();
		const span = box.width - THUMB;
		const travel = Math.min(1, Math.max(0, (event.clientX - box.left - THUMB / 2) / span));
		const detent = detents.find((at) => Math.abs(fractionOf(at) - travel) * span <= DETENT_PULL);
		return detent ?? snap(min + travel * (max - min));
	}

	function update(next: number) {
		if (next === draft) return;
		draft = next;
		oninput?.(next);
	}

	function commit() {
		if (draft !== null && draft !== value) onchange(draft);
		draft = null;
	}

	function pointerDown(event: PointerEvent) {
		if (disabled || event.button !== 0) return;
		dragging = true;
		pointerX = event.clientX;
		track!.setPointerCapture(event.pointerId);
		update(fromPointer(event));
	}

	function pointerMove(event: PointerEvent) {
		if (!dragging) return;
		const before = fraction;
		update(fromPointer(event));
		stretch?.follow(fraction === before ? 0 : event.clientX - pointerX, event.timeStamp);
		pointerX = event.clientX;
	}

	function release() {
		dragging = false;
		commit();
	}

	function keyTarget(key: string) {
		const page = Math.max(step, (max - min) / 10);
		return {
			ArrowRight: current + step,
			ArrowUp: current + step,
			ArrowLeft: current - step,
			ArrowDown: current - step,
			PageUp: current + page,
			PageDown: current - page,
			Home: min,
			End: max
		}[key];
	}

	function keydown(event: KeyboardEvent) {
		const target = keyTarget(event.key);
		if (target === undefined || disabled) return;
		event.preventDefault();
		update(snap(target));
		commit();
	}
</script>

<div
	bind:this={track}
	role="slider"
	tabindex={disabled ? -1 : 0}
	aria-label={label}
	aria-valuemin={min}
	aria-valuemax={max}
	aria-valuenow={current}
	aria-valuetext={format?.(current)}
	aria-disabled={disabled}
	class="slider"
	style:--thumb="{THUMB}px"
	style:--fraction={fraction}
	class:dragging
	class:disabled
	onpointerdown={pointerDown}
	onpointermove={pointerMove}
	onlostpointercapture={release}
	onkeydown={keydown}
>
	<div class="rail">
		<div class="fill"></div>
		{#each detents as at (at)}
			<span class="detent" style:--at={fractionOf(at)}></span>
		{/each}
	</div>
	<div class="handle">
		<div class="thumb" {@attach (thumb) => void (stretch = new Stretch(thumb))}></div>
		{#if dragging && format}
			<span class="value">{format(current)}</span>
		{/if}
	</div>
</div>

<style>
	.slider {
		position: relative;
		height: var(--rail);
		width: 100%;
		min-width: 120px;
		border-radius: var(--radius-pill);
		touch-action: none;
		user-select: none;
		--rail: 6px;
		--travel: calc(var(--thumb) / 2 + var(--fraction) * (100% - var(--thumb)));
	}

	.slider::before {
		position: absolute;
		inset: -11px 0;
		content: '';
	}

	.slider:focus-visible {
		outline-offset: calc((var(--thumb) - var(--rail)) / 2 + 2px);
	}

	.slider.disabled {
		opacity: 0.4;
	}

	.rail {
		position: absolute;
		inset: 0;
		border-radius: var(--radius-pill);
		background: var(--control);
		overflow: hidden;
	}

	.fill {
		height: 100%;
		background: var(--accent);
		translate: calc(var(--travel) - 100%) 0;
	}

	.detent {
		position: absolute;
		top: 1px;
		bottom: 1px;
		left: calc(var(--thumb) / 2 + var(--at) * (100% - var(--thumb)) - 2px);
		width: 4px;
		border-radius: var(--radius-pill);
		background: var(--text);
		opacity: 0.35;
	}

	.handle {
		position: absolute;
		inset: 0;
		translate: var(--travel) 0;
		pointer-events: none;
	}

	.fill,
	.handle {
		transition: translate var(--spring-snappy-duration) var(--spring-snappy);
	}

	.dragging .fill,
	.dragging .handle {
		transition: none;
	}

	.thumb {
		position: absolute;
		top: calc((var(--rail) - var(--thumb)) / 2);
		left: 0;
		height: var(--thumb);
		width: var(--thumb);
		margin-left: calc(var(--thumb) / -2);
		border-radius: var(--radius-pill);
		background: var(--text);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
		transition: scale var(--motion-quick) var(--ease-decelerate);
	}

	.slider:not(.disabled):hover .thumb,
	.dragging .thumb {
		scale: 1.1;
	}

	.value {
		position: absolute;
		bottom: calc((var(--rail) + var(--thumb)) / 2 + 8px);
		left: 0;
		transform: translateX(-50%);
		padding: 3px 9px;
		border-radius: var(--radius-pill);
		background: var(--popover);
		font-size: 12px;
		font-weight: 600;
		white-space: nowrap;
		box-shadow: 0 4px 16px var(--shadow-soft);
	}
</style>
