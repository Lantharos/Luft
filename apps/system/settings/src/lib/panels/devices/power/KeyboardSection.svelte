<script lang="ts">
	import Keyboard from '@luft/symbols/icons/keyboard';
	import Sun from '@luft/symbols/icons/sun';
	import { t } from '@luft/i18n';
	import { Slider } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { commands } from '#lib/bindings.js';
	import type { Keyboard as Backlit } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';

	const STEPS: Record<number, string[]> = {
		2: ['settings-power-backlight-off', 'settings-power-backlight-low', 'settings-power-backlight-high'],
		3: ['settings-power-backlight-off', 'settings-power-backlight-low', 'settings-power-backlight-medium', 'settings-power-backlight-high']
	};

	let { keyboard }: { keyboard: Backlit } = $props();

	let steps = $derived(STEPS[keyboard.max]?.map((label, value) => ({ value, label: t(label) })));
	const share = (level: number) => (level === 0 ? t('settings-power-backlight-off') : percent(level / keyboard.max));
	const set = (level: number) => commands.powerSetKeyboard({ id: keyboard.id, level });
</script>

{#if keyboard.max === 1}
	<ToggleTile title={t('settings-power-backlight')} icon={Keyboard} checked={keyboard.level > 0} onchange={(on) => set(on ? 1 : 0)} />
{:else if steps}
	<OptionTiles title={t('settings-power-backlight')} options={steps} value={keyboard.level} onchange={set}>
		{#snippet visual(option)}
			<span style:opacity={0.25 + (0.75 * option.value) / keyboard.max}><Sun size={26} /></span>
		{/snippet}
	</OptionTiles>
{:else}
	<Card title={t('settings-power-backlight')} icon={Keyboard}>
		{#snippet action()}<span class="tabular-nums text-[var(--text-soft)]">{share(keyboard.level)}</span>{/snippet}
		<Slider label={t('settings-power-backlight')} value={keyboard.level} max={keyboard.max} step={1} format={share} oninput={set} onchange={set} />
	</Card>
{/if}
