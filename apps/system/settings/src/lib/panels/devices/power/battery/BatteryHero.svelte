<script lang="ts">
	import type { Battery } from '#lib/bindings.js';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import { percent } from '#lib/format.js';
	import { batteryStatus } from '../format';
	import BatteryShape from './BatteryShape.svelte';
	import ChargeHistory from './ChargeHistory.svelte';

	let { battery }: { battery: Battery } = $props();
</script>

<Hero class="@container flex items-center gap-6">
	<BatteryShape {battery} width={96} height={50} />
	<div class="ml-2 flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="text-[28px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">{percent(battery.level / 100)}</span>
		<span class="truncate text-[14px] text-[var(--text-muted)]">{batteryStatus(battery, true)}</span>
	</div>
	<span class="hidden @[560px]:contents"><ChargeHistory /></span>
</Hero>
