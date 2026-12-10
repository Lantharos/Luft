<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import ChevronRight from '@luft/symbols/icons/chevron-right';
	import type { Tint } from '#lib/panels/registry.js';
	import TintedIcon from '#lib/components/tiles/TintedIcon.svelte';

	interface Props {
		title: string;
		icon: Component;
		tint: Tint;
		value?: string | null;
		alert?: boolean;
		danger?: boolean;
		disabled?: boolean;
		onclick: () => void;
		trailing?: Snippet;
	}

	let { title, icon, tint, value, alert = false, danger = false, disabled = false, onclick, trailing }: Props = $props();
</script>

<button type="button" class="nav-tile" class:danger {disabled} {onclick}>
	<TintedIcon {icon} {tint} size={20} />
	<span class="label">{title}</span>
	{#if trailing}
		{@render trailing()}
	{:else if value}
		<span class="value" class:alert>{value}</span>
	{/if}
	<ChevronRight size={14} class="chevron" />
</button>

<style>
	.nav-tile {
		display: flex;
		min-width: 0;
		height: 58px;
		align-items: center;
		gap: 12px;
		padding: 0 14px 0 13px;
		border-radius: 15px;
		background: var(--card);
		text-align: left;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.nav-tile:hover:not(:disabled) {
		background: var(--card-hover);
	}

	.nav-tile:disabled {
		opacity: 0.45;
	}

	.label {
		min-width: 0;
		flex: none;
		max-width: 100%;
		overflow: hidden;
		font-size: 14px;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.danger .label {
		color: var(--danger);
	}

	.value {
		min-width: 0;
		flex: 1 1 0;
		overflow: hidden;
		text-align: right;
		font-size: 13px;
		color: var(--text-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.value.alert {
		color: var(--danger);
	}

	.nav-tile :global(.chevron) {
		flex: none;
		margin-left: auto;
		color: var(--text-muted);
		transition: color var(--motion-tap) var(--ease-decelerate);
	}

	.nav-tile:hover:not(:disabled) :global(.chevron) {
		color: var(--text);
	}
</style>
