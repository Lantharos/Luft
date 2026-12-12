<script lang="ts">
	import { t } from '@luft/i18n';
	import Users from '@luft/symbols/icons/users';
	import { Avatar } from '@luft/ui';
	import type { User } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import { accountType, displayName } from './api';

	let { others, version }: { others: User[]; version: number } = $props();
</script>

<Card title={t('settings-users-others')} icon={Users} span={2}>
	<ul class="flex flex-col gap-2.5">
		{#each others as user (user.userName)}
			<li class="flex min-w-0 items-center gap-2.5">
				<Avatar picture={user.picture} name={displayName(user)} size={32} {version} />
				<span class="flex min-w-0 flex-col">
					<span class="truncate text-[13.5px]">{displayName(user)}</span>
					<span class="truncate text-[12px] text-[var(--text-muted)]">{accountType(user)}</span>
				</span>
			</li>
		{/each}
	</ul>
</Card>
