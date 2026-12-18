<script lang="ts">
	import type { GlassStyle } from './glass.js';

	interface Props {
		style: GlassStyle;
		wallpaper: string | null;
		frost: number;
	}

	let { style, wallpaper, frost }: Props = $props();
</script>

<span class="preview {style}" style:--frost={frost} aria-hidden="true">
	{#if wallpaper}
		<img src={wallpaper} alt="" decoding="async" />
	{/if}
	<span class="glass">
		{#if wallpaper}
			<img class="behind" src={wallpaper} alt="" decoding="async" />
		{/if}
		<span class="lightness"></span>
		<span class="tint"></span>
	</span>
</span>

<style>
	.preview {
		--glass-surface: var(--kestrel-dark-surface, #121211);
		--maris-cover: 0.8;
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 2;
		container-type: inline-size;
		overflow: hidden;
		border-radius: 10px;
		background: var(--control);
	}

	:global(:root[data-scheme='light']) .preview {
		--glass-surface: var(--kestrel-light-surface, #fbfbf9);
		--maris-cover: 0.5;
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.glass {
		position: absolute;
		inset: 12cqw;
		border-radius: 14px;
		overflow: hidden;
		isolation: isolate;
	}

	.behind {
		inset: -12cqw;
		width: 100cqw;
		max-width: none;
		height: 50cqw;
	}

	.lightness,
	.tint {
		position: absolute;
		inset: 0;
	}

	.luca .behind {
		filter: blur(5px);
	}

	.luca .tint,
	.rina .tint {
		background: var(--sidebar-glass);
	}

	.rina .behind {
		transform: scale(1.12);
		filter: blur(calc(5px * var(--frost)));
	}

	.rina .tint {
		box-shadow: inset 1px 1px 3px rgb(255 255 255 / 0.3);
	}

	.maris .behind {
		filter: blur(9px);
	}

	.maris .lightness {
		background: var(--glass-surface);
		mix-blend-mode: luminosity;
	}

	.maris .tint {
		background: var(--glass-surface);
		opacity: var(--maris-cover);
	}
</style>
