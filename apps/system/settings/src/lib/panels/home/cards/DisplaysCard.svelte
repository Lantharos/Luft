<script lang="ts">
	import Monitor from '@luft/symbols/icons/monitor';
	import { i18n, t } from '@luft/i18n';
	import type { Displays } from '#lib/bindings.js';
	import { draftFrom, footprint, modeOf, monitorOf } from '#lib/panels/devices/display/config.js';
	import HomeCard from '../HomeCard.svelte';

	const WIDTH = 96;
	const HEIGHT = 54;
	const GAP = 3;

	let { displays }: { displays: Displays } = $props();

	let outputs = $derived(draftFrom(displays).outputs.filter((output) => output.enabled));
	let rects = $derived(outputs.map((output) => ({ ...footprint(displays, output), primary: output.primary })));
	let view = $derived.by(() => {
		const left = Math.min(...rects.map((rect) => rect.x));
		const top = Math.min(...rects.map((rect) => rect.y));
		const width = Math.max(...rects.map((rect) => rect.x + rect.width)) - left;
		const height = Math.max(...rects.map((rect) => rect.y + rect.height)) - top;
		return { left, top, scale: Math.min(WIDTH / width, HEIGHT / height) };
	});
	let title = $derived(outputs.length === 1 ? monitorOf(displays, outputs[0].connector).name : t('settings-home-displays', { count: outputs.length }));
	let detail = $derived.by(() => {
		if (outputs.length !== 1) return new Intl.ListFormat(i18n.formats).format(outputs.map((output) => monitorOf(displays, output.connector).name));
		const mode = modeOf(displays, outputs[0]);
		return `${t('settings-display-resolution', { width: String(mode.width), height: String(mode.height) })} · ${t('settings-display-refresh-rate', { rate: Math.round(mode.refresh) })}`;
	});
</script>

<HomeCard icon={Monitor} tint="devices" link="display" {title} {detail}>
	{#snippet corner()}
		<svg width={WIDTH} height={HEIGHT} viewBox="0 0 {WIDTH} {HEIGHT}" aria-hidden="true">
			{#each rects as rect (rect.id)}
				<rect
					x={(rect.x - view.left) * view.scale + 1}
					y={(rect.y - view.top) * view.scale + 1}
					width={Math.max(rect.width * view.scale - GAP, 1)}
					height={Math.max(rect.height * view.scale - GAP, 1)}
					rx="5"
					fill="var(--tint-devices)"
					opacity={rect.primary || rects.length === 1 ? 1 : 0.55}
				/>
			{/each}
		</svg>
	{/snippet}
</HomeCard>
