<script lang="ts">
	import type { Component } from 'svelte';

	interface Props {
		icon: Component<{ size?: number }>;
		title: string;
		detail: string;
		checked: boolean;
		onclick: () => void;
	}

	let { icon: Icon, title, detail, checked, onclick }: Props = $props();
</script>

<button type="button" class="kind" role="radio" aria-checked={checked} {onclick}>
	<Icon size={22} />
	<span class="flex flex-col gap-0.5">
		<span class="font-medium">{title}</span>
		<span class="text-[12.5px] text-[var(--text-muted)]">{detail}</span>
	</span>
</button>

<style>
	.kind {
		display: flex;
		flex-direction: column;
		gap: 12px;
		border-radius: 16px;
		padding: 16px 14px 14px;
		background: var(--surface);
		text-align: left;
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			box-shadow var(--motion-tap) var(--ease-decelerate);
	}

	.kind:hover {
		background: var(--surface-hover);
	}

	.kind[aria-checked='true'] {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
</style>
