<script lang="ts">
	import type { Component } from 'svelte';
	import ChevronRight from '@luft/symbols/icons/chevron-right';
	import type { Tint } from '#lib/panels/registry.js';
	import IconTile from '#lib/components/tiles/IconTile.svelte';

	interface Props {
		title: string;
		icon: Component;
		tint: Tint;
		value?: string | null;
		alert?: boolean;
		onclick: () => void;
	}

	let { title, icon, tint, value, alert = false, onclick }: Props = $props();
</script>

<button type="button" class="nav-tile" {onclick}>
	<IconTile {icon} {tint} size={30} />
	<span class="text">
		<span class="label">{title}</span>
		{#if value}
			<span class={['value', { alert }]}>{value}</span>
		{/if}
	</span>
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

	.nav-tile:hover {
		background: var(--card-hover);
	}

	.text {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
	}

	.label {
		overflow: hidden;
		font-size: 14px;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.value {
		overflow: hidden;
		font-size: 12.5px;
		color: var(--text-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.value.alert {
		color: var(--danger);
	}

	.nav-tile :global(.chevron) {
		flex: none;
		color: var(--text-muted);
		transition: color var(--motion-tap) var(--ease-decelerate);
	}

	.nav-tile:hover :global(.chevron) {
		color: var(--text);
	}
</style>
