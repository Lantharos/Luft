const LETTER_OR_DIGIT = /^(?:Key([A-Z])|Digit(\d))$/;
const PUNCTUATION: Record<string, string> = {
	Backquote: '`',
	Minus: '-',
	Equal: '=',
	BracketLeft: '[',
	BracketRight: ']',
	Backslash: '\\',
	Semicolon: ';',
	Quote: "'",
	Comma: ',',
	Period: '.',
	Slash: '/'
};

/**
 * The key a shortcut is matched by. Where the layout types something else than Latin, as Greek and
 * Cyrillic ones do, it's what the same key types on a Latin layout.
 */
export function latinKey({ key, code, shiftKey }: Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey'>) {
	if (key <= '~') return key;
	const [, letter, digit] = LETTER_OR_DIGIT.exec(code) ?? [];
	if (letter) return shiftKey ? letter : letter.toLowerCase();
	return digit ?? PUNCTUATION[code] ?? key;
}
