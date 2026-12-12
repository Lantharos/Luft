<script lang="ts">
	import Power from '@luft/symbols/icons/power';
	import { t } from '@luft/i18n';
	import { errorText } from '@luft/ui';
	import type { SigningKey, Startup } from '#lib/bindings.js';
	import { installSignedStartup, restart } from '../api';
	import StatusCard from './StatusCard.svelte';

	let { key, startup, onsecureboot }: { key: SigningKey; startup: Startup; onsecureboot: () => void } = $props();

	let busy = $state(false);
	let error = $state('');

	let step = $derived.by(() => {
		if (startup.withoutKey || (!startup.installed && key.state !== 'enrolled')) {
			if (key.state === 'pending') return 'pending';
			return key.available ? 'enroll' : null;
		}
		if (startup.installed) return startup.measured ? 'on' : 'restart';
		return startup.available ? 'install' : null;
	});

	let description = $derived.by(() => {
		if (step === 'restart') return t('settings-security-signed-startup-restart');
		if (step === 'pending') return key.missed ? t('settings-security-signed-startup-retry') : t('settings-security-signed-startup-finish');
		if (step === 'enroll' && key.missed) return t('settings-security-signed-startup-gave-up');
		return t('settings-security-signed-startup-purpose');
	});

	async function attempt(action: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await action();
		} catch (reason) {
			error = errorText(reason);
		}
		busy = false;
	}
</script>

{#if step === 'on' && key.nextKey && key.nextKey !== 'enrolled'}
	<StatusCard title={t('settings-security-signed-startup')} detail={t('settings-security-signed-startup-next')} icon={Power} alert onclick={onsecureboot} />
{:else if step === 'on'}
	<StatusCard title={t('settings-security-signed-startup')} detail={t('settings-security-signed-startup-on')} icon={Power} />
{:else if step === 'pending' || step === 'enroll'}
	<StatusCard title={t('settings-security-signed-startup')} detail={description} icon={Power} alert onclick={onsecureboot} />
{:else if step}
	<StatusCard title={t('settings-security-signed-startup')} detail={description} icon={Power} {error}>
		{#if step === 'restart'}
			<button type="button" class="button" disabled={busy} onclick={() => attempt(restart)}>{t('settings-protection-restart')}</button>
		{:else}
			<button type="button" class="button" disabled={busy} onclick={() => attempt(installSignedStartup)}>{t('settings-protection-turn-on')}</button>
		{/if}
	</StatusCard>
{/if}
