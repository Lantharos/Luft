<script lang="ts">
	import { t } from '@luft/i18n';
	import { appearance, EmptyState, GlassShell, latinKey, TitleBar, Toast } from '@luft/ui';
	import Monitor from '@luft/symbols/icons/monitor';
	import { onMount } from 'svelte';
	import DialogHost from '#lib/dialogs/DialogHost.svelte';
	import MachineView from '#lib/machine/MachineView.svelte';
	import Sidebar from '#lib/shell/Sidebar.svelte';
	import { dialogs } from '#lib/state/dialogs.svelte.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import { popouts } from '#lib/state/popouts.svelte.js';

	onMount(() => {
		void machines.start();
		return popouts.watch();
	});

	$effect(() => {
		document.documentElement.dataset.scheme = appearance.scheme;
	});

	function shortcut(event: KeyboardEvent) {
		if (dialogs.current || event.defaultPrevented) return;
		const machine = machines.selected;
		const typing = event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable]');
		if (event.ctrlKey && latinKey(event).toLowerCase() === 'n') dialogs.open({ kind: 'new' });
		else if (machine && event.key === 'F2') dialogs.open({ kind: 'rename', machine });
		else if (machine && event.key === 'Delete' && !typing) dialogs.open({ kind: 'delete', machine });
		else return;
		event.preventDefault();
	}
</script>

<svelte:window onkeydown={shortcut} />

<GlassShell>
	<Sidebar />
	<main class="glass-content">
		{#if machines.selected}
			{#key machines.selected.id}
				<MachineView machine={machines.selected} />
			{/key}
		{:else}
			<TitleBar />
			{#if machines.loaded}
				<EmptyState icon={Monitor} title={t('terrarium-empty')} action={{ label: t('terrarium-new'), run: () => dialogs.open({ kind: 'new' }) }} />
			{/if}
		{/if}
	</main>
</GlassShell>

<DialogHost />
<Toast toast={machines.notices.current} dismissible ondismiss={machines.notices.dismiss} />
