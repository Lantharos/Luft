<script lang="ts">
	import PrinterIcon from '@luft/symbols/icons/printer';
	import type { Snippet } from 'svelte';

	interface Props {
		name: string;
		detail: string;
		alert?: boolean;
		onclick?: () => void;
		action?: Snippet;
	}

	let { name, detail, alert = false, onclick, action }: Props = $props();
</script>

{#snippet body()}
	<span class={['glyph', { alert }]}><PrinterIcon size={20} /></span>
	<span class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="truncate text-[14.5px] font-medium">{name}</span>
		<span class={['truncate text-[12.5px]', { 'text-[var(--danger)]': alert, 'text-[var(--text-muted)]': !alert }]}>{detail}</span>
	</span>
	{@render action?.()}
{/snippet}

{#if onclick}
	<button type="button" class="tile opens" {onclick}>{@render body()}</button>
{:else}
	<div class="tile">{@render body()}</div>
{/if}

<style>
	.tile {
		--span: 3;
		display: flex;
		min-width: 0;
		min-height: 72px;
		align-items: center;
		gap: 13px;
		padding: 12px 14px;
		border-radius: 20px;
		background: var(--card);
		text-align: left;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.opens:hover {
		background: var(--card-hover);
	}

	.glyph {
		display: grid;
		width: 44px;
		height: 44px;
		flex: none;
		place-items: center;
		border-radius: 14px;
		background: var(--tint-devices);
		color: #fff;
	}

	.glyph.alert {
		background: var(--danger);
	}
</style>
