<script lang="ts">
	import { t } from '@luft/i18n';
	import { RecoveryEntry, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';

	let { label, phrase = $bindable() }: { label: string; phrase: string } = $props();
	let input = $state('');
	let problem = $state('');

	$effect(() => {
		const key = input;
		phrase = '';
		problem = '';
		if (!key) return;
		let active = true;
		void commands.securityCheckHomeKey({ key }).then((valid) => {
			if (!active) return;
			if (valid) phrase = key;
			else problem = t('settings-homes-check');
		}).catch((reason) => {
			if (active) problem = errorText(reason);
		});
		return () => { active = false; };
	});
</script>

<RecoveryEntry {label} bind:value={input} error={problem} />
