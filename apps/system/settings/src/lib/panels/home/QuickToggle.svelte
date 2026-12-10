<script lang="ts">
	import type { Component } from 'svelte';

	interface Props {
		icon: Component;
		label: string;
		on: boolean;
		disabled?: boolean;
		onchange: (on: boolean) => void;
	}

	let { icon: Icon, label, on, disabled = false, onchange }: Props = $props();
</script>

<button type="button" class="toggle" class:on role="switch" aria-checked={on} {disabled} onclick={() => onchange(!on)}>
	<span class="glyph"><Icon size={16} /></span>
	<span class="truncate">{label}</span>
</button>

<style>
	.toggle {
		display: flex;
		min-width: 0;
		height: 60px;
		align-items: center;
		gap: 12px;
		padding: 0 16px;
		border-radius: 18px;
		background: var(--card);
		color: var(--text-soft);
		font-size: 14px;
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

	.glyph {
		display: grid;
		width: 32px;
		height: 32px;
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
