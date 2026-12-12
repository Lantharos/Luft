<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, Row, TextField } from '@luft/ui';
	import type { Profile } from '@luft/network';
	import type { Errors } from '../validate';
	import DialogFields from './DialogFields.svelte';

	interface Props {
		profile: Profile;
		custom: boolean;
		errors: Errors;
		onclose: () => void;
	}

	let { profile = $bindable(), custom, errors, onclose }: Props = $props();

	let mtu = $state(untrack(() => (profile.mtu ? String(profile.mtu) : '')));

	function setMtu(text: string) {
		mtu = text;
		profile.mtu = text.trim() ? Number(text) : 0;
	}
</script>

<Dialog title={t('settings-network-advanced')} wide {onclose}>
	<DialogFields>
		{#if custom}
			<Row title={t('settings-network-mac-custom')}>
				<div class="w-[260px]">
					<TextField label={t('settings-network-mac-custom')} bind:value={profile.mac} placeholder="12:34:56:78:9A:BC" error={errors.mac} live />
				</div>
			</Row>
		{/if}
		<Row title={t('settings-network-mtu')} description={t('settings-network-mtu.description')}>
			<div class="w-[120px]">
				<TextField label={t('settings-network-mtu.label')} bind:value={() => mtu, setMtu} placeholder={t('settings-network-automatic')} inputmode="numeric" error={errors.mtu} />
			</div>
		</Row>
	</DialogFields>
	{#snippet actions()}
		<button type="button" class="button primary" onclick={onclose}>{t('settings-more-done')}</button>
	{/snippet}
</Dialog>
