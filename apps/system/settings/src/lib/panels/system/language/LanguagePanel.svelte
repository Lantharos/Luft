<script lang="ts">
	import { commands, events } from '#lib/bindings.js';
	import type { Clock, Zone } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import ClockHero from './datetime/ClockHero.svelte';
	import ClockTiles from './datetime/ClockTiles.svelte';
	import { CLOCK_KEYS, type ClockSettings } from './datetime/clockSettings';
	import FormatTiles from './datetime/FormatTiles.svelte';
	import { useTicker } from './datetime/ticker.svelte';
	import ZoneCard from './datetime/ZoneCard.svelte';
	import FormatsCard from './region/FormatsCard.svelte';
	import LanguageCard from './region/LanguageCard.svelte';

	const desktop = useSettings<ClockSettings>('org.gnome.desktop.interface', CLOCK_KEYS);
	const ticker = useTicker(() => desktop.values['clock-show-seconds'] ?? false);

	let clock = $state<Clock | null>(null);
	let zones = $state.raw<Zone[]>([]);

	let hour12 = $derived(desktop.values['clock-format'] === '12h');

	$effect(() => {
		void commands.datetimeClock().then((state) => (clock = state));
		void commands.datetimeZones().then((list) => (zones = list));
		return events.datetimeChanged((state) => (clock = state));
	});
</script>

{#if clock}
	<Dash>
		<ClockHero {clock} now={ticker.now} {hour12} seconds={desktop.values['clock-show-seconds'] ?? false} />
		<ZoneCard {clock} {zones} now={ticker.now} {hour12} />
	</Dash>
{/if}

<Dash>
	<LanguageCard />
	<FormatsCard />
</Dash>

<FormatTiles {desktop} now={ticker.now} />
<ClockTiles {desktop} now={ticker.now} {hour12} />
