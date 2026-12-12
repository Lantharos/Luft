<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { commands, events } from '#lib/bindings.js';
	import type { Bluetooth, Displays, PowerState, SoundSnapshot, Storage } from '#lib/bindings.js';
	import { NetworkState } from '#lib/panels/connections/network/state.svelte.js';
	import { hiddenByPolicy } from '#lib/panels/registry.js';
	import { hardware } from '#lib/state/hardware.svelte.js';
	import BatteryCard from './cards/BatteryCard.svelte';
	import DisplaysCard from './cards/DisplaysCard.svelte';
	import NetworkCard from './cards/NetworkCard.svelte';
	import SoundCard from './cards/SoundCard.svelte';
	import StorageCard from './cards/StorageCard.svelte';
	import SecurityCard from './cards/SecurityCard.svelte';
	import UpdatesCard from './cards/UpdatesCard.svelte';
	import WallpaperCard from './cards/WallpaperCard.svelte';
	import { SecurityState } from '#lib/panels/protection/security/state.svelte.js';
	import QuickToggles from './QuickToggles.svelte';

	const connections = new NetworkState();
	const security = new SecurityState();

	let displays = $state<Displays | null>(null);
	let sound = $state<SoundSnapshot | null>(null);
	let storage = $state<Storage | null>(null);
	let power = $state<PowerState | null>(null);
	let bluetooth = $state<Bluetooth | null>(null);

	let output = $derived(sound?.outputs.find((device) => device.name === sound?.defaultOutput));
	let shown = (id: string) => !hiddenByPolicy(id);

	let showNetwork = $derived(shown('network'));
	let showWallpaper = $derived(shown('appearance'));
	let showDisplays = $derived(shown('display') && Boolean(displays?.logical.length));
	let showSound = $derived(shown('sound') && Boolean(output));
	let showStorage = $derived(shown('system') && Boolean(storage));
	let showUpdates = $derived(shown('system'));
	let showBattery = $derived(shown('power') && Boolean(power?.battery));
	let showSecurity = $derived(shown('privacy') && Boolean(security.trust?.disk.device));

	let large = $derived([showNetwork, showWallpaper].filter(Boolean).length);
	let small = $derived([showDisplays, showSound, showStorage, showUpdates, showBattery, showSecurity].filter(Boolean).length);
	let besideLonelyLarge = $derived(large % 2 ? Math.min(small, 4) : 0);
	let narrowTail = $derived(small % 2);
	let wideTail = $derived((small - besideLonelyLarge) % 4);

	onMount(() => {
		connections.start();
		void security.start();
	});
	onDestroy(() => security.stop());
	onDestroy(events.displayChanged((next) => (displays = next)));
	onDestroy(events.soundChanged((next) => (sound = next)));
	onDestroy(events.powerChanged((next) => (power = next)));
	onDestroy(events.bluetoothChanged((next) => (bluetooth = next)));
	void commands.displayState().then((next) => (displays = next));
	void commands.soundStart();
	void commands.aboutStorage().then((next) => (storage = next));
	void commands.powerState().then((next) => (power = next));
	if (hardware.present?.bluetooth) {
		void commands.bluetoothFollow({ followed: true }).then((next) => (bluetooth = next));
		onDestroy(() => void commands.bluetoothFollow({ followed: false }));
	}
</script>

<div class="@container flex flex-col gap-3">
	<div class="cards" data-narrow-tail={narrowTail} data-wide-tail={wideTail}>
		{#if showNetwork}
			<NetworkCard {connections} />
		{/if}
		{#if showWallpaper}
			<WallpaperCard />
		{/if}
		{#if showDisplays && displays}
			<DisplaysCard {displays} />
		{/if}
		{#if showSound && output}
			<SoundCard {output} />
		{/if}
		{#if showStorage && storage}
			<StorageCard {storage} />
		{/if}
		{#if showUpdates}
			<UpdatesCard />
		{/if}
		{#if showBattery && power?.battery}
			<BatteryCard battery={power.battery} />
		{/if}
		{#if showSecurity}
			<SecurityCard {security} />
		{/if}
	</div>
	<QuickToggles {connections} {bluetooth} nightLight={Boolean(displays?.nightLight)} />
</div>

<style>
	.cards {
		display: grid;
		grid-auto-flow: dense;
		grid-auto-rows: 148px;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		gap: 12px;
	}

	.cards > :global(.small) {
		grid-column: span 6;
	}

	.cards > :global(.large) {
		grid-column: span 12;
	}

	.cards[data-narrow-tail='1'] > :global(.small:last-child) {
		grid-column: span 12;
	}

	@container (min-width: 640px) {
		.cards > :global(.small),
		.cards[data-narrow-tail='1'] > :global(.small:last-child) {
			grid-column: span 3;
		}

		.cards > :global(.large) {
			grid-column: span 6;
		}

		.cards[data-wide-tail='1'] > :global(.small:last-child) {
			grid-column: span 12;
		}

		.cards[data-wide-tail='2'] > :global(.small:nth-last-child(-n + 2)) {
			grid-column: span 6;
		}

		.cards[data-wide-tail='3'] > :global(.small:nth-last-child(-n + 3)) {
			grid-column: span 4;
		}
	}
</style>
