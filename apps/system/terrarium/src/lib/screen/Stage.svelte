<script lang="ts">
	import { t } from '@luft/i18n';
	import { ProgressBar, Spinner } from '@luft/ui';
	import Play from '@luft/symbols/icons/play';
	import Power from '@luft/symbols/icons/power';
	import type { Snippet } from 'svelte';
	import { commands, type Machine } from '#lib/bindings.js';
	import { stateLabel } from '#lib/format.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import { showsLive } from './live';
	import Screen from './Screen.svelte';

	interface Props {
		machine: Machine;
		/** What sits right under the screen, and the height it needs with its gap. */
		below?: Snippet;
		reserve?: number;
		away?: boolean;
	}

	let { machine, below, reserve = 0, away = false }: Props = $props();

	let frame = $state({ width: 0, height: 0 });
	let aspect = $state(16 / 9);
	let waking = $state(false);

	let id = $derived(machine.id);
	let live = $derived(showsLive(machine.state) && machines.visible && !away);
	let picture = $derived(machines.pictures.get(id));
	let resting = $derived(machine.state === 'asleep' || machine.state === 'paused');

	async function wake() {
		waking = true;
		await machines.run(() => (machine.state === 'paused' ? commands.resume({ id }) : commands.start({ id })));
		waking = false;
	}

	function measure(element: HTMLElement) {
		const watch = new ResizeObserver(([entry]) => {
			frame = { width: entry.contentRect.width, height: entry.contentRect.height - reserve };
		});
		watch.observe(element);
		return () => watch.disconnect();
	}
</script>

<div class="frame" style:--aspect={aspect} style:--reserve="{reserve}px" {@attach measure}>
	<div class="column">
	<div class="screen">
		{#if live}
			{#key id}
				<Screen machine={id} {frame} onsize={(width, height) => (aspect = width / height)} />
			{/key}
		{:else}
			{#if picture && machine.state !== 'off' && machine.state !== 'preparing'}
				<img class="picture" src={picture} alt="" draggable="false" />
			{/if}
			<div class={['veil', { clear: !picture }]}>
				{#if machine.state === 'preparing'}
					<div class="flex w-64 flex-col items-center gap-3">
						<p>{stateLabel(machine)}</p>
						<ProgressBar fraction={machine.preparing?.fraction ?? null} label={stateLabel(machine)} class="w-full" />
					</div>
				{:else if machine.state === 'saving' || machine.state === 'starting' || machine.state === 'stopping'}
					<Spinner size={22} />
				{:else if resting || machine.state === 'off'}
					<button type="button" class="wake" aria-label={resting ? t('terrarium-wake') : t('terrarium-start')} disabled={waking} onclick={wake}>
						{#if waking}
							<Spinner size={22} />
						{:else if machine.state === 'off'}
							<Power size={24} />
						{:else}
							<Play size={24} />
						{/if}
					</button>
					{#if machine.state === 'asleep'}
						<p>{t('terrarium-wakes-soon')}</p>
					{/if}
				{/if}
				{#if away && showsLive(machine.state)}
					<p>{t('terrarium-in-own-window')}</p>
				{/if}
				{#if machine.problem}
					<p class="problem" data-selectable>{machine.problem}</p>
				{/if}
			</div>
		{/if}
	</div>
	{@render below?.()}
	</div>
</div>

<style>
	.frame {
		display: grid;
		min-height: 0;
		flex: 1;
		place-items: center;
		container-type: size;
	}

	.column {
		display: flex;
		width: min(100cqw, (100cqh - var(--reserve)) * var(--aspect));
		flex-direction: column;
		gap: 18px;
	}

	.screen {
		position: relative;
		width: 100%;
		aspect-ratio: var(--aspect);
		overflow: hidden;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--screen-edge), 0 12px 40px rgba(0, 0, 0, 0.35);
	}

	.picture {
		position: absolute;
		inset: 0;
		height: 100%;
		width: 100%;
		object-fit: cover;
	}

	.veil {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		background: rgba(10, 10, 9, 0.62);
		color: rgba(255, 255, 255, 0.78);
		font-size: 13px;
		backdrop-filter: blur(18px) saturate(0.6);
	}

	.veil.clear {
		background: #000;
	}

	.wake {
		display: grid;
		height: 64px;
		width: 64px;
		place-items: center;
		border-radius: var(--radius-pill);
		background: rgba(255, 255, 255, 0.92);
		color: #181817;
		box-shadow: 0 8px 30px rgba(0, 0, 0, 0.4);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.wake:hover:not(:disabled) {
		background: #fff;
	}

	.problem {
		max-width: 60%;
		text-align: center;
	}
</style>
