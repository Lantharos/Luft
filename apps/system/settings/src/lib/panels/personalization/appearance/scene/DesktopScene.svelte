<script lang="ts">
	import type { App } from '#lib/bindings.js';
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
	let laid = $derived(layTaskbar(scene.taskbar, height));
</script>

<div
	class="scene"
	class:dark={scene.dark}
	class:black={scene.dark && scene.pureBlack}
	aria-hidden="true"
	style:aspect-ratio={shape}
	style:--corner={scene.rounded ? `${Math.max(4, 12 * scale * 1.4)}px` : '0'}
	style:--pill={scene.rounded ? '999px' : '0'}
	bind:clientWidth={width}
>
	{#if scene.wallpaper}
		<img src={scene.wallpaper} alt="" decoding="async" style:object-position={objectPosition(scene.focus)} />
	{/if}
	<span class="frame back-frame"><SceneWindow glass={scene.glass} {accent} back /></span>
	<span class="frame front-frame"><SceneWindow glass={scene.glass} {accent} /></span>
	{#if scene.taskbar.shown && width}
		<SceneTaskbar {laid} look={scene.taskbar.look} material={scene.glass} frost={scene.frost} style={scene.taskbar.style} {scale} {apps} rounded={scene.rounded} />
	{/if}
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
