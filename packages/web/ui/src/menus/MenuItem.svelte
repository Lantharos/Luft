<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		danger?: boolean;
		disabled?: boolean;
		checked?: boolean;
		leaves?: boolean;
		onclick: () => void;
		children: Snippet;
	}

	let { danger = false, disabled = false, checked, leaves = false, onclick, children }: Props = $props();
</script>

<button
	type="button"
	role={checked === undefined ? 'menuitem' : 'menuitemradio'}
	aria-checked={checked}
	class={['menu-item', { danger }]}
	data-leaves={leaves || undefined}
	{disabled}
	{onclick}
>
	{@render children()}
</button>
