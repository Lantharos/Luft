<script lang="ts">
	import Volume2 from '@luft/symbols/icons/volume-2';
	import VolumeX from '@luft/symbols/icons/volume-x';
	import { t } from '@luft/i18n';
	import { Select, Slider } from '@luft/ui';
	import { commands, type AppView } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';

	interface Props {
		app: AppView;
		choices: { value: number; label: string }[];
		max: number;
	}

	let { app, choices, max }: Props = $props();

	const setVolume = (volume: number) => commands.soundSetVolume({ target: 'app', index: app.index, volume });
</script>

<div class="app">
	<div class="flex min-h-8 items-center gap-3">
		<span class="min-w-0 flex-1 truncate text-[15px] font-semibold">{app.name}</span>
		{#if choices.length > 1}
			<Select label={t('settings-sound-app-output', { app: app.name })} options={choices} value={app.output} onchange={(output) => commands.soundMoveApp({ index: app.index, output })} />
		{/if}
	</div>
	<div class="flex items-center gap-3">
		<button
			type="button"
			class="mute"
			class:muted={app.muted}
			aria-pressed={app.muted}
			aria-label={app.muted ? t('settings-sound-unmute', { name: app.name }) : t('settings-sound-mute', { name: app.name })}
			onclick={() => commands.soundSetMute({ target: 'app', index: app.index, muted: !app.muted })}
		>
			{#if app.muted}<VolumeX size={16} />{:else}<Volume2 size={16} />{/if}
		</button>
		<div class="min-w-0 flex-1">
			<Slider label={app.name} value={Math.min(app.volume, max)} {max} format={percent} disabled={app.muted} oninput={setVolume} onchange={setVolume} />
		</div>
		<span class="w-10 text-right text-[13px] text-[var(--text-soft)] tabular-nums">{percent(app.volume)}</span>
	</div>
</div>

<style>
	.app {
		--span: 3;
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 14px;
		padding: 16px 18px;
		border-radius: 22px;
		background: var(--card);
	}

	.mute {
		display: grid;
		width: 32px;
		height: 32px;
		flex: none;
		place-items: center;
		border-radius: 10px;
		background: var(--control);
		color: var(--text-soft);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.mute:hover {
		background: var(--control-hover);
		color: var(--text);
	}

	.mute.muted {
		color: var(--text-muted);
	}
</style>
