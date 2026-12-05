<script lang="ts">
	import type { App } from '#lib/bindings.js';
	import { objectPosition } from '../../wallpaper/api';
	import { layTaskbar, SCREEN_WIDTH, type Scene, type ScenePart } from './scene';
	import SceneTaskbar from './SceneTaskbar.svelte';
	import SceneWindow from './SceneWindow.svelte';

	interface Props {
		scene: Scene;
		accent: string;
		shape: number;
		apps?: App[];
		labels?: Record<ScenePart | 'preview', string>;
		onopen?: (part: ScenePart) => void;
	}

	let { scene, accent, shape, apps = [], labels, onopen }: Props = $props();

	let width = $state(0);
	let height = $derived(SCREEN_WIDTH / shape);
	let scale = $derived(width / SCREEN_WIDTH);
	let laid = $derived(layTaskbar(scene.taskbar, height));
	let targets = $derived(laid.bar ? [laid.bar] : laid.islands.map((island) => island.box));
	const percent = (value: number, of: number) => `${(value / of) * 100}%`;
</script>

<div
	class="scene"
	class:dark={scene.dark}
	class:black={scene.dark && scene.pureBlack}
	role={onopen ? 'group' : undefined}
	aria-label={onopen ? labels?.preview : undefined}
	aria-hidden={onopen ? undefined : 'true'}
	style:aspect-ratio={shape}
	style:--corner={scene.rounded ? `${Math.max(4, 12 * scale * 1.4)}px` : '0'}
	style:--pill={scene.rounded ? '999px' : '0'}
	bind:clientWidth={width}
>
	{#if scene.wallpaper}
		<img src={scene.wallpaper} alt="" decoding="async" style:object-position={objectPosition(scene.focus)} />
	{/if}
	{#if onopen && labels}
		<button type="button" class="part wallpaper" aria-label={labels.wallpaper} onclick={() => onopen('wallpaper')}></button>
	{/if}
	<span class="windows">
		<span class="frame back-frame"><SceneWindow glass={scene.glass} {accent} back /></span>
		{#if onopen && labels}
			<button type="button" class="frame front-frame part" aria-label={labels.window} onclick={() => onopen('window')}>
				<SceneWindow glass={scene.glass} {accent} />
			</button>
		{:else}
			<span class="frame front-frame"><SceneWindow glass={scene.glass} {accent} /></span>
		{/if}
	</span>
	{#if scene.taskbar.shown && width}
		<SceneTaskbar {laid} look={scene.taskbar.look} style={scene.taskbar.style} {scale} {apps} rounded={scene.rounded} />
		{#if onopen && labels}
			{#each targets as box, index (index)}
				<button
					type="button"
					class="part taskbar"
					aria-label={index === 0 ? labels.taskbar : undefined}
					aria-hidden={index === 0 ? undefined : 'true'}
					tabindex={index === 0 ? undefined : -1}
					style:left={percent(box.x, SCREEN_WIDTH)}
					style:top={percent(box.y, height)}
					style:width={percent(box.width, SCREEN_WIDTH)}
					style:height={percent(box.height, height)}
					onclick={() => onopen('taskbar')}
				></button>
			{/each}
		{/if}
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

	.windows {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.front-frame.part {
		pointer-events: auto;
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

	.part {
		position: absolute;
		border-radius: var(--corner) !important;
		outline: none;
		transition: box-shadow var(--motion-tap) var(--ease-decelerate);
	}

	.part.wallpaper {
		inset: 0;
		border-radius: inherit !important;
	}

	.part:hover,
	.part:focus-visible {
		box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.85), 0 0 0 4px rgba(0, 0, 0, 0.18);
	}

	.wallpaper:hover,
	.wallpaper:focus-visible {
		box-shadow: inset 0 0 0 3px rgba(255, 255, 255, 0.7);
	}
</style>
