<script lang="ts">
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import { t } from '@luft/i18n';
	import type { Drives } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import { openDisks } from '#lib/panels/system/overview/api.js';
	import { percent } from './describe';

	let { drives }: { drives: Drives } = $props();

	let description = $derived.by(() => {
		const changing = drives.changing;
		if (changing) {
			const args = { percent: percent(changing.progress) };
			const paused = changing.state === 'paused';
			if (changing.change === 'decrypt')
				return paused ? t('settings-encryption-drive-decrypting-paused', args) : t('settings-encryption-drive-decrypting', args);
			return paused ? t('settings-encryption-drive-encrypting-paused', args) : t('settings-encryption-drive-encrypting', args);
		}
		if (drives.autoUnlock) return t('settings-encryption-drives-auto-unlock', { count: drives.autoUnlock });
		return t('settings-encryption-drives-hint');
	});
</script>

<Card title={t('settings-encryption-drives')} icon={HardDrive} span={2} onclick={openDisks}>
	<span class="text-[13.5px] text-[var(--text-soft)]">{description}</span>
</Card>
