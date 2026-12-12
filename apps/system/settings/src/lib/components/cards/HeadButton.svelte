<script lang="ts">
	import type { Component } from 'svelte';
	import Plus from '@luft/symbols/icons/plus';

	interface Props {
		label: string;
		icon?: Component;
		disabled?: boolean;
		onclick: () => void;
	}

	let { label, icon: Icon = Plus, disabled = false, onclick }: Props = $props();
</script>

<button type="button" class="head" {disabled} {onclick}>
	<Icon size={14} />
	{label}
</button>

<style>
	.head {
		display: inline-flex;
		height: 30px;
		flex: none;
		align-items: center;
		gap: 6px;
		padding: 0 12px 0 10px;
		border-radius: var(--radius-pill);
		background: var(--control);
		font-size: 13px;
		font-weight: 600;
		color: var(--text-soft);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.head:hover:not(:disabled) {
		background: var(--control-hover);
		color: var(--text);
	}

	.head:disabled {
		opacity: 0.4;
	}

	.head :global(svg) {
		color: var(--text-muted);
	}
</style>
