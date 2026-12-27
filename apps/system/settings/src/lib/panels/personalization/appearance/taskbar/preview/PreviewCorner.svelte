<script lang="ts">
	import BatteryFull from '@luft/symbols/icons/battery-full';
	import Volume2 from '@luft/symbols/icons/volume-2';
	import Wifi from '@luft/symbols/icons/wifi';
	import { isVerticalEdge, type Edge } from '@luft/ui/taskbar';
	import StartMark from '../StartMark.svelte';

	let { edge, shown, start, style }: { edge: Edge; shown: boolean; start: boolean; style: string } = $props();
</script>

<div class={['corner', edge, { vertical: isVerticalEdge(edge), shown }]} {style} aria-hidden="true">
	{#if start}
		<span class="pill round">
			<span class="gust"><StartMark size={13} /></span>
		</span>
	{/if}
	<span class="pill">
		<Wifi size={11} />
		<Volume2 size={11} />
		<BatteryFull size={11} />
	</span>
</div>

<style>
	.corner {
		position: absolute;
		right: 8px;
		bottom: 8px;
		display: flex;
		gap: 5px;
		opacity: 0;
		pointer-events: none;
		transform: translateY(8px);
		transition:
			opacity var(--motion-tap) var(--ease-decelerate),
			transform var(--spring-snappy-duration) var(--spring-snappy);
	}

	.corner.top {
		top: 8px;
		bottom: auto;
		transform: translateY(-8px);
	}

	.corner.vertical {
		flex-direction: column;
		align-items: flex-start;
	}

	.corner.left {
		right: auto;
		left: 8px;
		transform: translateX(-8px);
	}

	.corner.right {
		align-items: flex-end;
		transform: translateX(8px);
	}

	.corner.shown {
		opacity: 1;
		transform: none;
	}

	.pill {
		display: flex;
		height: 23px;
		align-items: center;
		gap: 6px;
		padding: 0 9px;
		border-radius: 999px;
		background: var(--surface);
		backdrop-filter: var(--backdrop);
		color: var(--ink);
	}

	.pill.round {
		width: 23px;
		justify-content: center;
		padding: 0;
	}

	.gust {
		display: grid;
	}
</style>
