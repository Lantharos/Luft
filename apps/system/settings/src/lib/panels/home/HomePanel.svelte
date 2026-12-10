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
	<div class="grid grid-flow-dense auto-rows-[148px] grid-cols-2 gap-3 @[640px]:grid-cols-4">
		{#if shown('network')}
			<NetworkCard {connections} />
		{/if}
		{#if shown('appearance')}
			<WallpaperCard />
		{/if}
		{#if shown('display') && displays?.logical.length}
			<DisplaysCard {displays} />
		{/if}
		{#if shown('sound') && output}
			<SoundCard {output} />
		{/if}
		{#if shown('system') && storage}
			<StorageCard {storage} />
		{/if}
		{#if shown('system')}
			<UpdatesCard />
		{/if}
		{#if shown('power') && power?.battery}
			<BatteryCard battery={power.battery} />
		{/if}
		{#if shown('privacy') && security.trust?.disk.device}
			<SecurityCard {security} />
		{/if}
	</div>
	<QuickToggles {connections} {bluetooth} nightLight={Boolean(displays?.nightLight)} />
</div>
