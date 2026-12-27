<script lang="ts">
	import type { App } from '#lib/bindings.js';
	import { fadeDepth } from '@luft/ui/taskbar';
	import EdgeFade from '../taskbar/EdgeFade.svelte';
	import { objectPosition } from '../wallpaper/api';
	import { layTaskbar, SCREEN_WIDTH, type Scene } from './scene';
	import SceneTaskbar from './SceneTaskbar.svelte';
	import SceneWindow from './SceneWindow.svelte';

	interface Props {
		scene: Scene;
		accent: string;
		shape: number;
		apps?: App[];
	}

	let { scene, accent, shape, apps = [] }: Props = $props();

	let width = $state(0);
	let height = $derived(SCREEN_WIDTH / shape);
	let scale = $derived(width / SCREEN_WIDTH);
	let bars = $derived(scene.taskbar.shown && width ? layTaskbar(scene.taskbar, height) : []);
</script>

<div
	class={['scene', { dark: scene.dark, black: scene.dark && scene.pureBlack }]}
	aria-hidden="true"
	style:aspect-ratio={shape}
	style:--corner={scene.rounded ? `${Math.max(4, 12 * scale * 1.4)}px` : '0'}
	style:--pill={scene.rounded ? '999px' : '0'}
	bind:clientWidth={width}
>
	{#if scene.wallpaper}
		<img src={scene.wallpaper} alt="" decoding="async" style:object-position={objectPosition(scene.focus)} />
	{/if}
	{#each bars.filter(({ look }) => look === 'gradient') as { edge, clearance } (edge)}
		<EdgeFade {edge} depth={fadeDepth(clearance) * scale} dark={scene.dark} />
	{/each}
	<span class="frame back-frame"><SceneWindow glass={scene.glass} {accent} back /></span>
	<span class="frame front-frame"><SceneWindow glass={scene.glass} {accent} /></span>
	{#each bars as bar (bar.edge)}
		<SceneTaskbar {bar} material={scene.glass} frost={scene.frost} {scale} {apps} rounded={scene.rounded} />
	{/each}
</div>

<style>
	.scene {
		position: relative;
		overflow: hidden;
		width: 100%;
		border-radius: inherit;
		background: var(--control);
		--window: #fbfbf9;
		--side: #eeeeea;
		--line: rgba(27, 27, 25, 0.14);
	}

	.scene.dark {
		--window: #1c1c1a;
		--side: #151514;
		--line: rgba(243, 243, 239, 0.16);
	}

	.scene.black {
		--window: #000000;
		--side: #0a0a0a;
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.frame {
		position: absolute;
		display: block;
	}

	.back-frame {
		top: 10%;
		left: 46%;
		width: 40%;
		height: 46%;
		opacity: 0.94;
	}

	.front-frame {
		top: 20%;
		left: 14%;
		width: 52%;
		height: 56%;
	}
</style>
