<script lang="ts">
	import { onMount } from 'svelte';
	import { appWindow } from '@lantharos/sabine';
	import { appearance, GlassShell, PageStage } from '@luft/ui';
	import Fingerprint from '#lib/steps/firstboot/Fingerprint.svelte';
	import NetworkType from '#lib/steps/firstboot/NetworkType.svelte';
	import SecureBoot from '#lib/steps/firstboot/SecureBoot.svelte';
	import Ready from '#lib/steps/firstboot/Ready.svelte';
	import HandedOver from '#lib/steps/handover/HandedOver.svelte';
	import Account from '#lib/steps/live/Account.svelte';
	import Destination from '#lib/steps/live/destination/Destination.svelte';
	import Early from '#lib/steps/live/Early.svelte';
	import Finishing from '#lib/steps/live/Finishing.svelte';
	import Network from '#lib/steps/live/network/Network.svelte';
	import Organization from '#lib/steps/live/Organization.svelte';
	import Owner from '#lib/steps/live/Owner.svelte';
	import Protect from '#lib/steps/live/Protect.svelte';
	import Region from '#lib/steps/live/Region.svelte';
	import Welcome from '#lib/steps/owner/Welcome.svelte';
	import { flow } from '#lib/state/flow.svelte.js';
	import { install } from '#lib/state/install.svelte.js';
	import { regional } from '#lib/state/regional.svelte.js';
	import { setup } from '#lib/state/setup.svelte.js';

	const STEPS = {
		welcome: Welcome,
		region: Region,
		early: Early,
		owner: Owner,
		organization: Organization,
		destination: Destination,
		network: Network,
		account: Account,
		finishing: Finishing,
		'network-type': NetworkType,
		'secure-boot': SecureBoot,
		protect: Protect,
		fingerprint: Fingerprint,
		ready: Ready,
		'handed-over': HandedOver
	};

	onMount(() => {
		const stopping = setup.start();
		appWindow.revealWhen(stopping);
		return () => void stopping.then((stop) => stop());
	});

	$effect(() => {
		document.documentElement.dataset.scheme = appearance.scheme;
	});

	$effect(() => {
		void [regional.language, regional.keyboard, regional.zone];
		if (install.started && !install.failed) void install.configure().catch(() => {});
	});

	$effect(() => {
		if (install.failed && flow.step === 'account') flow.goTo('finishing');
	});

	let Step = $derived(flow.step ? STEPS[flow.step] : null);
</script>

<GlassShell class="setup-window glass-surface">
	<main class="relative flex min-w-0 flex-1 flex-col overflow-hidden">
		<div class="drag-region absolute inset-x-0 top-0 z-10 h-10"></div>
		{#if setup.ready && Step}
			<PageStage page={flow.step} depth={flow.index} scrolls={false} class="absolute inset-0">
				<Step />
			</PageStage>
		{/if}
	</main>
</GlassShell>
