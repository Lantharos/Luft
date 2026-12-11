<script lang="ts">
	import { Spinner, tooltip } from '@luft/ui';
	import type { Component } from 'svelte';

	interface Props {
		icon: Component<{ size?: number }>;
		label: string;
		disabled?: boolean;
		run: () => Promise<unknown>;
	}

	let { icon: Icon, label, disabled = false, run }: Props = $props();

	let busy = $state(false);

	async function click() {
		busy = true;
		await run();
		busy = false;
	}
</script>

<button type="button" class="icon-button" aria-label={label} aria-busy={busy} disabled={disabled || busy} {@attach tooltip(label)} onclick={click}>
	{#if busy}
		<Spinner size={16} />
	{:else}
		<Icon size={18} />
	{/if}
</button>
