<script lang="ts">
	import { t } from '@luft/i18n';
	import type { Trust } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import DrivesCard from './DrivesCard.svelte';
	import Homes from './homes/Homes.svelte';
	import EncryptionHero from './EncryptionHero.svelte';
	import UnlockCards from './unlocking/UnlockCards.svelte';

	let { trust, onclose }: { trust: Trust; onclose: () => void } = $props();

	let disk = $derived(trust.disk);
	let unlockable = $derived(disk.encrypted && disk.newKey === 'no');
</script>

<SubPage title={t('settings-encryption')} {onclose}>
	<EncryptionHero {disk} withoutKey={trust.startup.withoutKey} />

	{#if unlockable || trust.drives.available}
		<Dash>
			{#if unlockable && disk.privateHomes}
				<Homes ready={disk.recoveryUsers} kept={disk.keptHomes} available={disk.tpmUnlocks} trusted={disk.unlock.includes('tpm')} />
			{:else if unlockable}
				<UnlockCards {trust} />
			{/if}
			{#if trust.drives.available}
				<DrivesCard drives={trust.drives} />
			{/if}
		</Dash>
	{/if}
</SubPage>
