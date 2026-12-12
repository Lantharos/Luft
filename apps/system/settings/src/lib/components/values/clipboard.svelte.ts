const COPIED_FOR = 2000;

export const copied = $state({ text: '' });

export async function copy(text: string) {
	await navigator.clipboard.writeText(text);
	copied.text = text;
	setTimeout(() => {
		if (copied.text === text) copied.text = '';
	}, COPIED_FOR);
}
