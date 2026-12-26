<script lang="ts">
	import Check from '@luft/symbols/icons/check';
	import Copy from '@luft/symbols/icons/copy';
	import { t } from '@luft/i18n';
	import { Dialog, IconButton } from '@luft/ui';
	import { copied, copy } from './clipboard.svelte';

	interface Props {
		title: string;
		values: string[];
		shown?: number;
		mono?: boolean;
	}

	let { title, values, shown = 2, mono = true }: Props = $props();

	let open = $state(false);
</script>

<div class="flex flex-wrap gap-1.5">
	{#each values.slice(0, shown) as value (value)}
		<span class={['chip', { 'font-mono': mono }]} data-selectable>{value}</span>
	{/each}
	{#if values.length > shown}
		<button type="button" class="chip more" onclick={() => (open = true)}>{t('settings-chips-more', { count: values.length - shown })}</button>
	{/if}
</div>

{#if open}
	<Dialog {title} wide onclose={() => (open = false)}>
		<div class="flex flex-col gap-0.5">
			{#each values as value (value)}
				<div class="line">
					<span class={['min-w-0 flex-1 truncate text-[13.5px]', { 'font-mono': mono }]} data-selectable>{value}</span>
					<IconButton icon={copied.text === value ? Check : Copy} label={t('settings-copy-label', { text: value })} onclick={() => copy(value)} />
				</div>
			{/each}
		</div>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (open = false)}>{t('settings-more-done')}</button>
		{/snippet}
	</Dialog>
{/if}

<style>
	.chip {
		display: inline-flex;
		height: 28px;
		max-width: 100%;
		align-items: center;
		overflow: hidden;
		padding: 0 11px;
		border-radius: var(--radius-pill);
		background: var(--control);
		font-size: 12.5px;
		color: var(--text-soft);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chip.font-mono {
		font-size: 12px;
	}

	.more {
		color: var(--text);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.more:hover {
		background: var(--control-hover);
	}

	.line {
		display: flex;
		min-height: 40px;
		align-items: center;
		gap: 8px;
		padding: 0 4px 0 12px;
		border-radius: 12px;
		background: var(--surface);
	}
</style>
