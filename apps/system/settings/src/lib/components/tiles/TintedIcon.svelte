<script lang="ts">
	import type { Component } from 'svelte';
	import type { Tint } from '#lib/panels/registry.js';

	interface Props {
		icon: Component;
		tint: Tint | null;
		size: number;
	}

	let { icon: Icon, tint, size }: Props = $props();
</script>

<Icon {size} class="flex-none" style={tint ? `color: var(--tint-${tint})` : undefined} aria-hidden="true" />
