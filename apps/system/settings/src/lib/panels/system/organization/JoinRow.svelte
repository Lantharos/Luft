<script lang="ts">
	import Building from '@luft/symbols/icons/building-2';
	import { t } from '@luft/i18n';
	import { Row, Section } from '@luft/ui';
	import { commands, type Member } from '#lib/bindings.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import JoinDialog from './JoinDialog.svelte';

	let joining = $state(false);
	let member = $state<Member | null>(null);

	$effect(() => {
		void policy.current;
		void commands.organizationCurrent().then((current) => (member = current)).catch(() => {});
	});
</script>

{#if member && !member.name}
	<Section>
		<Row title={t('settings-about-join')} icon={Building} onclick={() => (joining = true)} />
	</Section>
{/if}

{#if joining}
	<JoinDialog onclose={() => (joining = false)} />
{/if}
