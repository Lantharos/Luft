<script lang="ts">
	import AppWindow from '@luft/symbols/icons/app-window';
	import Fingerprint from '@luft/symbols/icons/fingerprint-pattern';
	import Microchip from '@luft/symbols/icons/microchip';
	import Monitor from '@luft/symbols/icons/monitor';
	import RectangleEllipsis from '@luft/symbols/icons/rectangle-ellipsis';
	import { t } from '@luft/i18n';
	import { commands } from '#lib/bindings.js';
	import type { Keyring } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { reseal, setPin } from './api';
	import { sealed } from './describe';
	import type { Runner } from './runner.svelte';

	interface Props {
		keyring: Keyring;
		fingerprintReader: boolean;
		runner: Runner;
		onaccess: () => void;
	}

	let { keyring, fingerprintReader, runner, onaccess }: Props = $props();

	let resealable = $derived(keyring.chip === 'ready' && !keyring.tpmSealed);
	let fingerprints = $derived(fingerprintReader && sealed(keyring));
</script>

<Dash>
	{#if resealable}
		<Card title={t('settings-passwords-seal-title')} icon={Microchip} span={6} alert>
			<div class="flex items-center gap-4">
				<span class="flex-1 text-[13.5px] text-[var(--text-soft)]">{t('settings-passwords-seal-description')}</span>
				<button type="button" class="button" disabled={runner.busy || keyring.locked} onclick={() => runner.run(reseal)}>{t('settings-passwords-seal')}</button>
			</div>
		</Card>
	{/if}

	{#if fingerprints && keyring.fingerprintUnlock}
		<Card title={t('settings-passwords-fingerprint-on')} icon={Fingerprint} span={3}>
			<span class="text-[13.5px] text-[var(--text-soft)]">{t('settings-passwords-fingerprint-on-description')}</span>
		</Card>
	{:else if fingerprints}
		<Card title={t('settings-passwords-fingerprint')} icon={Fingerprint} span={3} onclick={() => app.open('accounts')}>
			<span class="text-[13.5px] text-[var(--text-soft)]">{t('settings-passwords-fingerprint-description')}</span>
		</Card>
	{/if}

	<Card title={t('settings-passwords-apps')} icon={AppWindow} span={3} onclick={keyring.locked ? undefined : onaccess}>
		<span class="text-[13.5px] text-[var(--text-soft)]">{keyring.locked ? t('settings-passwords-apps-locked') : t('settings-passwords-apps-description')}</span>
	</Card>

	<ToggleTile
		title={t('settings-passwords-lock-with-screen')}
		icon={Monitor}
		checked={keyring.lockWithScreen}
		disabled={keyring.locked || runner.busy}
		onchange={(enabled) => runner.run(() => commands.keyringLockWithScreen({ enabled }))}
	/>

	{#if fingerprints && (keyring.fingerprintUnlock || keyring.pin)}
		<ToggleTile
			title={t('settings-passwords-pin')}
			description={keyring.locked ? t('settings-passwords-pin-locked') : t('settings-passwords-pin-description')}
			icon={RectangleEllipsis}
			checked={keyring.pin}
			disabled={keyring.locked || runner.busy}
			onchange={(enabled) => runner.run(() => setPin(enabled))}
		/>
	{/if}
</Dash>
