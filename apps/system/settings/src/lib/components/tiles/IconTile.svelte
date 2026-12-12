<script lang="ts">
	import type { Component } from 'svelte';
	import type { Tint } from '#lib/panels/registry.js';

	interface Props {
		icon: Component;
		tint: Tint;
		size?: number;
	}

	let { icon: Icon, tint, size = 24 }: Props = $props();
</script>

<span class="tile" style:--tint="var(--tint-{tint})" style:width="{size}px" style:height="{size}px" style:border-radius="{Math.round(size * 0.31)}px">
	<Icon size={Math.round(size * 0.6)} />
</span>

<style>
	.tile {
		display: inline-grid;
		flex: none;
		place-items: center;
		background: var(--tint);
		color: #fff;
	}
</style>
