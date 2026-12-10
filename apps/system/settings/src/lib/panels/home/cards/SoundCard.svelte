<script lang="ts">
	import Volume2 from '@luft/symbols/icons/volume-2';
	import VolumeX from '@luft/symbols/icons/volume-x';
	import { t } from '@luft/i18n';
	import type { DeviceView } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import HomeCard from '../HomeCard.svelte';

	let { output }: { output: DeviceView } = $props();
</script>

<HomeCard
	icon={output.muted ? VolumeX : Volume2}
	tint="devices"
	link="sound"
	title={output.description}
	detail={output.muted ? t('settings-home-muted') : t('settings-home-volume', { volume: percent(output.volume) })}
	level={output.muted ? 0 : output.volume}
/>
