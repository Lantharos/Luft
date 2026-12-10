<script lang="ts">
	import { t } from '@luft/i18n';
	import Paintbrush from '@luft/symbols/icons/paintbrush';
	import { Row, Section, Switch } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import MessageContent from './MessageContent.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const notifications = useSettings<{ 'show-in-lock-screen': boolean }>('org.gnome.desktop.notifications', ['show-in-lock-screen']);

	let lockNotifications = $derived(notifications.values['show-in-lock-screen'] ?? true);
</script>

<SubPage title={t('settings-appearance-lock-screen')} {onclose}>
	<Section>
		<Row
			title={t('settings-appearance-lock-edit')}
			description={t('settings-appearance-lock-edit-description')}
			icon={Paintbrush}
			onclick={() => commands.appearanceEditLockScreen()} />
	</Section>
	<Section>
		<Row title={t('settings-notifications-show-lock-screen')}>
			<Switch label={t('settings-notifications-show-lock-screen')} checked={lockNotifications} onchange={(on) => notifications.set('show-in-lock-screen', on)} />
		</Row>
		<MessageContent lockScreen={lockNotifications} />
	</Section>
</SubPage>
