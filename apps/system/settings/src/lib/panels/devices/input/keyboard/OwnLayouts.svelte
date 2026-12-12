<script lang="ts">
	import Keyboard from '@luft/symbols/icons/keyboard';
	import Languages from '@luft/symbols/icons/languages';
	import Type from '@luft/symbols/icons/type';
	import { t } from '@luft/i18n';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { commands } from '#lib/bindings.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { openKeys } from './api';

	const inputSources = useSettings<{ sources: [string, string][] }>('org.gnome.desktop.input-sources', ['sources']);

	let keys = $state(false);

	let firstLayout = $derived((inputSources.values.sources ?? []).find(([type]) => type === 'xkb')?.[1] ?? 'us');

	void commands.keyboardKeysInstalled().then((installed) => (keys = installed));
</script>

{#if keys}
	<Group title={t('settings-keyboard-own')}>
		<Dash>
			<Card title={t('settings-keyboard-own-layout')} icon={Keyboard} span={2} onclick={() => void openKeys(`kestrel-keys:layout/new?from=${encodeURIComponent(firstLayout)}`)}>
				<span class="text-[13px] text-[var(--text-soft)]">{t('settings-keyboard-own-layout-description')}</span>
			</Card>
			<Card title={t('settings-keyboard-own-method')} icon={Languages} span={2} onclick={() => void openKeys('kestrel-keys:method/new')}>
				<span class="text-[13px] text-[var(--text-soft)]">{t('settings-keyboard-own-method-description')}</span>
			</Card>
			<Card title={t('settings-keyboard-own-open')} icon={Type} span={2} onclick={() => void openKeys('kestrel-keys:')}>
				<span class="text-[13px] text-[var(--text-soft)]">{t('settings-keyboard-own-open-description')}</span>
			</Card>
		</Dash>
	</Group>
{/if}
