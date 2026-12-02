<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		danger?: boolean;
		disabled?: boolean;
		checked?: boolean;
		onclick: () => void;
		children: Snippet;
	}

	let { danger = false, disabled = false, checked, onclick, children }: Props = $props();
</script>

<button
	type="button"
	role={checked === undefined ? 'menuitem' : 'menuitemradio'}
	aria-checked={checked}
	class="menu-item"
	class:danger
	{disabled}
	{onclick}
>
	{@render children()}
</button>
