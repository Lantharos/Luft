<script lang="ts">
	import { t } from '@luft/i18n';
	import { PasswordField, Select, TextField } from '@luft/ui';
	import { needsPassword, type Profile, type Security } from '@luft/network';
	import Card from '#lib/components/cards/Card.svelte';
	import { securityLabel } from '../../describe';
	import { newEnterprise } from '../../../../../../../adler/connections/network/mac';
	import type { Errors } from '../validate';
	import EnterpriseDialog from './EnterpriseDialog.svelte';
	import FieldLine from './FieldLine.svelte';

	interface Props {
		profile: Profile;
		password: string;
		errors: Errors;
		saved: boolean;
		onreveal: () => Promise<void>;
	}

	const CHOICES: Security[] = ['open', 'psk', 'sae', 'enterprise'];

	let { profile = $bindable(), password = $bindable(), errors, saved, onreveal }: Props = $props();

	let signingIn = $state(false);

	let security = $derived(profile.wireless?.security);
	let options = $derived(
		(security && !CHOICES.includes(security) ? [...CHOICES, security] : CHOICES).map((value) => ({ value, label: securityLabel(value) }))
	);
	let enterpriseInvalid = $derived(Object.keys(errors).some((key) => key.startsWith('enterprise.')) || (security === 'enterprise' && Boolean(errors.password)));

	function choose(next: Security) {
		profile.wireless!.security = next;
		if (next === 'enterprise') profile.wireless!.enterprise ??= newEnterprise();
	}
</script>

<Card title={t('settings-network-general')}>
	<FieldLine label={t('settings-network-name')} invalid={Boolean(errors.name)}>
		<TextField label={t('settings-network-name')} bind:value={profile.name} error={errors.name} />
	</FieldLine>
	{#if profile.wireless && security}
		<FieldLine label={t('settings-network-security')}>
			<Select label={t('settings-network-security-type')} {options} value={security} onchange={choose} />
		</FieldLine>
		{#if needsPassword(security)}
			<FieldLine label={t('settings-network-password')} invalid={Boolean(errors.password)}>
				<PasswordField
					label={t('settings-network-password')}
					bind:value={password}
					placeholder={saved ? t('settings-network-password-saved') : t('settings-network-password')}
					error={errors.password}
					onreveal={saved ? onreveal : undefined}
				/>
			</FieldLine>
		{:else if security === 'enterprise'}
			<FieldLine label={t('settings-network-eap')} invalid={enterpriseInvalid}>
				<button type="button" class="button" onclick={() => (signingIn = true)}>{t('settings-network-edit')}</button>
			</FieldLine>
		{/if}
	{/if}
</Card>

{#if signingIn && profile.wireless?.enterprise}
	<EnterpriseDialog bind:enterprise={profile.wireless.enterprise} bind:password {errors} {saved} {onreveal} onclose={() => (signingIn = false)} />
{/if}
