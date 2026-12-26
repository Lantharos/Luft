<script lang="ts">
	import type { Component } from 'svelte';
	import Lock from '@luft/symbols/icons/lock';
	import { t } from '@luft/i18n';

	interface Props {
		title: string;
		description?: string | null;
		icon: Component;
		checked: boolean;
		disabled?: boolean;
		locked?: boolean;
		span?: number;
		onchange: (checked: boolean) => void;
	}

	let { title, description, icon: Icon, checked, disabled = false, locked = false, span = 3, onchange }: Props = $props();
</script>

<button type="button" class={['toggle', { on: checked }]} role="switch" aria-checked={checked} aria-label={title} disabled={disabled || locked} style:--span={span} onclick={() => onchange(!checked)}>
	<span class="glyph"><Icon size={16} /></span>
	<span class="flex min-w-0 flex-1 flex-col">
		<span class="line-clamp-2 leading-snug">{title}</span>
		{#if locked}
			<span class="detail flex items-center gap-1"><Lock size={11} />{t('ui-row-managed')}</span>
		{:else if description}
			<span class="detail truncate">{description}</span>
		{/if}
	</span>
</button>

<style>
	.toggle {
		display: flex;
		min-width: 0;
		min-height: 60px;
		align-items: center;
		gap: 12px;
		padding: 10px 16px 10px 14px;
		border-radius: 18px;
		background: var(--card);
		color: var(--text-soft);
		font-size: 14px;
		font-weight: 500;
		text-align: left;
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.toggle:hover:not(:disabled) {
		background: var(--card-hover);
	}

	.toggle:disabled {
		opacity: 0.45;
	}

	.toggle.on {
		color: var(--text);
	}

	.detail {
		font-size: 12.5px;
		font-weight: 400;
		color: var(--text-muted);
	}

	.glyph {
		display: grid;
		width: 34px;
		height: 34px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--control);
		transition:
			background-color var(--motion-standard) var(--ease-decelerate),
			color var(--motion-standard) var(--ease-decelerate);
	}

	.on .glyph {
		background: var(--accent);
		color: var(--accent-text);
	}
</style>
