<script lang="ts">
	import { t } from '@luft/i18n';
	import { Section } from '@luft/ui';
	import type { Trust } from '#lib/bindings.js';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import DrivesRow from './DrivesRow.svelte';
	import EncryptionRow from './EncryptionRow.svelte';
	import UnlockSection from './unlocking/UnlockSection.svelte';

	let { trust, onclose }: { trust: Trust; onclose: () => void } = $props();

	let disk = $derived(trust.disk);
</script>

<SubPage title={t('settings-encryption')} {onclose}>
	<Section>
		<EncryptionRow {disk} withoutKey={trust.startup.withoutKey} />
		{#if trust.drives.available}
			<DrivesRow drives={trust.drives} />
		{/if}
	</Section>

	{#if disk.encrypted && disk.newKey === 'no'}
		<UnlockSection {trust} />
	{/if}
</SubPage>
