<script lang="ts">
	import Wrench from '@luft/symbols/icons/wrench';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { policy } from '#lib/state/policy.svelte.js';

	const WAIT_FOR_PERMISSION = { timeoutMs: 300_000 };

	let on = $state<boolean | null>(null);
	let confirming = $state(false);
	let busy = $state(false);
	let error = $state('');

	async function change(next: boolean) {
		busy = true;
		error = '';
		try {
			await commands.developerToolsSet({ on: next }, WAIT_FOR_PERMISSION);
			on = next;
		} catch (reason) {
			error = errorText(reason);
		}
		busy = false;
	}

	function toggle(next: boolean) {
		if (next) confirming = true;
		else void change(false);
	}

	void commands.developerTools().then((current) => (on = current));
</script>

{#if on !== null}
	<ToggleTile
		title={t('settings-developer-tools')}
		description={error || t('settings-developer-tools-description')}
		icon={Wrench}
		span={3}
		checked={on}
		disabled={busy}
		locked={policy.current?.developer.tools != null}
		onchange={toggle}
	/>
{/if}

{#if confirming}
	<ConfirmDialog
		title={t('settings-developer-tools-title')}
		description={t('settings-developer-tools-warning')}
		action={t('settings-protection-turn-on')}
		danger
		run={() => change(true)}
		onclose={() => (confirming = false)}
	/>
{/if}
