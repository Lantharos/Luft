<script lang="ts">
	import type { Snippet } from 'svelte';
	import Check from '@luft/symbols/icons/check';
	import Copy from '@luft/symbols/icons/copy';
	import { t } from '@luft/i18n';
	import { copied, copy } from './clipboard.svelte';

	let { text, extra }: { text: string; extra?: Snippet } = $props();
</script>

<div class="field">
	<span class="min-w-0 flex-1 truncate font-mono text-[14px]" data-selectable>{text}</span>
	{@render extra?.()}
	<button type="button" class="copy" aria-label={t('settings-copy-label', { text })} onclick={() => copy(text)}>
		{#if copied.text === text}<Check size={15} />{t('settings-copied')}{:else}<Copy size={15} />{t('settings-copy')}{/if}
	</button>
</div>

<style>
	.field {
		display: flex;
		min-height: 52px;
		align-items: center;
		gap: 8px;
		padding: 0 8px 0 18px;
		border-radius: 16px;
		background: color-mix(in oklab, var(--ink) 6%, transparent);
	}

	.copy {
		display: inline-flex;
		height: 36px;
		flex: none;
		align-items: center;
		gap: 7px;
		padding: 0 14px 0 11px;
		border-radius: var(--radius-pill);
		background: var(--control);
		font-size: 13px;
		font-weight: 600;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.copy:hover {
		background: var(--control-hover);
	}

	.copy :global(svg) {
		color: var(--text-soft);
	}
</style>
