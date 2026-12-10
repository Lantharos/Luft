<script lang="ts">
	import Monitor from '@luft/symbols/icons/monitor';
	import { i18n, t } from '@luft/i18n';
	import type { Displays } from '#lib/bindings.js';
	import { draftFrom, modeOf, monitorOf } from '#lib/panels/devices/display/config.js';
	import HomeCard from '../HomeCard.svelte';

	let { displays }: { displays: Displays } = $props();

	let outputs = $derived(draftFrom(displays).outputs.filter((output) => output.enabled));
	let title = $derived(outputs.length === 1 ? monitorOf(displays, outputs[0].connector).name : t('settings-home-displays', { count: outputs.length }));
	let detail = $derived.by(() => {
		if (outputs.length !== 1) return new Intl.ListFormat(i18n.formats).format(outputs.map((output) => monitorOf(displays, output.connector).name));
		const mode = modeOf(displays, outputs[0]);
		return `${t('settings-display-resolution', { width: String(mode.width), height: String(mode.height) })} · ${t('settings-display-refresh-rate', { rate: Math.round(mode.refresh) })}`;
	});
</script>

<HomeCard icon={Monitor} tint="devices" link="display" {title} {detail} />
