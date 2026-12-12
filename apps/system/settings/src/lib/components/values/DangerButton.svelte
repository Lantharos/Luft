<script lang="ts">
	import type { Component } from 'svelte';

	interface Props {
		title: string;
		icon: Component;
		disabled?: boolean;
		onclick: () => void;
	}

	let { title, icon: Icon, disabled = false, onclick }: Props = $props();
</script>

<button type="button" class="danger" {disabled} {onclick}>
	<Icon size={15} />
	{title}
</button>

<style>
	.danger {
		display: inline-flex;
		height: 36px;
		align-self: flex-start;
		align-items: center;
		gap: 8px;
		padding: 0 14px 0 12px;
		border-radius: var(--radius-pill);
		font-size: 13.5px;
		font-weight: 600;
		color: var(--danger);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.danger:hover:not(:disabled) {
		background: rgba(224, 170, 170, 0.1);
	}

	.danger:disabled {
		opacity: 0.4;
	}
</style>
