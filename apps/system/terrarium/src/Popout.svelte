<script lang="ts">
	import { appWindow } from '@lantharos/sabine';
	import { appearance, GlassShell, TitleBar, Toast } from '@luft/ui';
	import { onMount } from 'svelte';
	import Stage from '#lib/screen/Stage.svelte';
	import { machines } from '#lib/state/machines.svelte.js';
	import { popouts } from '#lib/state/popouts.svelte.js';

	interface Props {
		id: string;
	}

	let { id }: Props = $props();

	let machine = $derived(machines.list.find((known) => known.id === id) ?? null);

	onMount(() => {
		void machines.start({ pictures: false });
		return popouts.host(id);
	});

	$effect(() => {
		document.documentElement.dataset.scheme = appearance.scheme;
	});

	$effect(() => {
		if (machine) void appWindow.setTitle(machine.name);
		else if (machines.loaded) appWindow.close();
	});
</script>

<GlassShell>
	<main class="glass-content">
		<TitleBar title={machine?.name ?? ''} compact />
		{#if machine}
			<div class="flex min-h-0 flex-1 flex-col px-3 pb-3">
				<Stage {machine} />
			</div>
		{/if}
	</main>
</GlassShell>

<Toast toast={machines.notices.current} dismissible ondismiss={machines.notices.dismiss} />
