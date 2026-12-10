<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import ChevronDown from '@luft/symbols/icons/chevron-down';
	import { t } from '@luft/i18n';
	import { MenuButton, MenuItem, Slider } from '@luft/ui';
	import { commands, type DeviceView, type Direction } from '#lib/bindings.js';
	import TintedIcon from '#lib/components/tiles/TintedIcon.svelte';
	import { percent } from '#lib/format.js';

	interface Props {
		direction: Direction;
		device: DeviceView;
		devices: DeviceView[];
		max: number;
		icon: Component;
		mutedIcon: Component;
		meter: Snippet;
	}

	let { direction, device, devices, max, icon, mutedIcon, meter }: Props = $props();

	let port = $derived(device.ports.find((candidate) => candidate.name === device.port));
	let MuteIcon = $derived(device.muted ? mutedIcon : icon);

	function setVolume(volume: number) {
		void commands.soundSetVolume({ target: direction, index: device.index, volume });
	}
</script>

{#snippet name(open: boolean)}
	<span class="truncate text-[17px] font-semibold tracking-[-0.01em]">{device.description}</span>
	{#if devices.length > 1}
		<ChevronDown size={14} class={['flex-none text-[var(--text-muted)] transition-transform', open && 'rotate-180']} />
	{/if}
{/snippet}

<div class="card">
	<div class="flex min-w-0 items-center gap-3.5">
		<TintedIcon {icon} tint="devices" size={30} />
		<div class="flex min-w-0 flex-col">
			{#if devices.length > 1}
				<MenuButton label={direction === 'output' ? t('settings-sound-output-device') : t('settings-sound-input-device')} class="picker" trigger={name}>
					{#snippet children(close)}
						{#each devices as choice (choice.name)}
							<MenuItem
								checked={choice.name === device.name}
								onclick={() => {
									close();
									void commands.soundSetDefault({ direction, name: choice.name });
								}}
							>
								{choice.description}
							</MenuItem>
						{/each}
					{/snippet}
				</MenuButton>
			{:else}
				<span class="picker">{@render name(false)}</span>
			{/if}
			{#if port}
				<span class="truncate text-[13px] text-[var(--text-muted)]">{port.description}</span>
			{/if}
		</div>
	</div>
	<div class="mt-auto">{@render meter()}</div>
	<div class="flex items-center gap-3">
		<button
			type="button"
			class="mute"
			class:muted={device.muted}
			aria-pressed={device.muted}
			aria-label={device.muted ? t('settings-sound-unmute', { name: device.description }) : t('settings-sound-mute', { name: device.description })}
			onclick={() => commands.soundSetMute({ target: direction, index: device.index, muted: !device.muted })}
		>
			<MuteIcon size={16} />
		</button>
		<div class="min-w-0 flex-1">
			<Slider
				label={t('settings-sound-volume')}
				value={Math.min(device.volume, max)}
				{max}
				format={percent}
				disabled={device.muted}
				oninput={setVolume}
				onchange={(volume) => {
					setVolume(volume);
					if (direction === 'output') void commands.soundPlay({ name: 'audio-volume-change' });
				}}
			/>
		</div>
		<span class="w-10 text-right text-[13px] text-[var(--text-soft)] tabular-nums">{percent(device.volume)}</span>
	</div>
</div>

<style>
	.card {
		display: flex;
		min-width: 0;
		min-height: 212px;
		flex-direction: column;
		gap: 18px;
		padding: 18px;
		border-radius: 22px;
		background: var(--card);
	}

	.card :global(.picker) {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 6px;
		text-align: left;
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
