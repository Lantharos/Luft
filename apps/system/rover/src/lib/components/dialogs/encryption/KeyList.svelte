<script lang="ts">
	import SecurityKeyIcon from '@luft/symbols/icons/security-key';
	import X from '@luft/symbols/icons/x';
	import { t } from '@luft/i18n';
	import { IconButton } from '@luft/ui';
	import type { SecurityKey } from '#lib/bindings.js';

	interface Props {
		keys: SecurityKey[];
		onremove: (key: SecurityKey) => void;
	}

	let { keys, onremove }: Props = $props();
</script>

{#if keys.length > 0}
	<ul class="flex flex-col gap-1">
		{#each keys as key (key.credential)}
			<li class="flex h-10 items-center gap-3 rounded-[12px] bg-[var(--surface)] pr-1 pl-3 text-[13.5px]">
				<SecurityKeyIcon size={16} />
				<span class="min-w-0 flex-1 truncate">{key.name || t('rover-key-unnamed')}</span>
				<IconButton icon={X} label={t('rover-key-remove', { name: key.name || t('rover-key-unnamed') })} onclick={() => onremove(key)} />
			</li>
		{/each}
	</ul>
{/if}
