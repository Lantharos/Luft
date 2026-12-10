<script lang="ts">
	import BatteryCharging from '@luft/symbols/icons/battery-charging';
	import BatteryFull from '@luft/symbols/icons/battery-full';
	import type { Battery } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import { batteryStatus } from '#lib/panels/devices/power/format.js';
	import HomeCard from '../HomeCard.svelte';

	let { battery }: { battery: Battery } = $props();
</script>

<HomeCard
	icon={battery.charge === 'charging' ? BatteryCharging : BatteryFull}
	tint="devices"
	link="power"
	title={percent(battery.level / 100)}
	detail={batteryStatus(battery, false)}
	level={battery.level / 100}
/>
