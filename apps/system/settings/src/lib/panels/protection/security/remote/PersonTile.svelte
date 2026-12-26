<script lang="ts">
	import { Avatar } from '@luft/ui';
	import type { User } from '#lib/bindings.js';

	interface Props {
		person: User;
		label: string;
		checked: boolean;
		onchange: (checked: boolean) => void;
	}

	let { person, label, checked, onchange }: Props = $props();

	let name = $derived(person.realName || person.userName);
</script>

<button type="button" class={['person', { checked }]} role="switch" aria-checked={checked} aria-label={label} style:--span={1} onclick={() => onchange(!checked)}>
	<span class="face"><Avatar picture={person.picture} {name} size={44} /></span>
	<span class="max-w-full truncate">{name}</span>
</button>

<style>
	.person {
		display: flex;
		min-width: 0;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 16px 8px 13px;
		border-radius: 18px;
		background: var(--card);
		font-size: 13px;
		color: var(--text-soft);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			box-shadow var(--motion-tap) var(--ease-decelerate);
	}

	.person:hover {
		background: var(--card-hover);
	}

	.checked {
		box-shadow: inset 0 0 0 2px var(--accent);
		background: color-mix(in oklab, var(--accent) 9%, transparent);
		color: var(--text);
	}

	.face {
		display: flex;
		transition: filter var(--motion-standard) var(--ease-decelerate);
	}

	.person:not(.checked) .face {
		filter: grayscale(0.7) brightness(0.8);
	}
</style>
