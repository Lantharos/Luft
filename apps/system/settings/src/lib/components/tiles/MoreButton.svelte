<script lang="ts">
	import type { Snippet } from 'svelte';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';

	interface Props {
		title: string;
		children: Snippet;
	}

	let { title, children }: Props = $props();

	let open = $state(false);
</script>

<button type="button" class="button more" onclick={() => (open = true)}>
	<Ellipsis size={15} />
	{t('settings-more')}
</button>

{#if open}
	<Dialog {title} wide onclose={() => (open = false)}>
		<div class="flex flex-col gap-5">{@render children()}</div>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (open = false)}>{t('settings-more-done')}</button>
		{/snippet}
	</Dialog>
{/if}

<style>
	.more {
		align-self: flex-start;
		gap: 8px;
		color: var(--text-soft);
	}

	.more :global(svg) {
		color: var(--text-muted);
	}
</style>
