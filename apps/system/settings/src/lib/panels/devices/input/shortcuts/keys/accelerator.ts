import { t } from '@luft/i18n';

import { formatKeys } from '../../../../../../../adler/keyboard/format';
export { canonical, sameAccelerators, typesText } from '../../../../../../../adler/keyboard/format';

export const labels = (accelerator: string) => formatKeys(accelerator, t);

const CODES: Record<string, string> = {
	Space: 'space',
	Enter: 'Return',
	NumpadEnter: 'KP_Enter',
	Tab: 'Tab',
	Backspace: 'BackSpace',
	Delete: 'Delete',
	Insert: 'Insert',
	Home: 'Home',
	End: 'End',
	PageUp: 'Page_Up',
	PageDown: 'Page_Down',
	ArrowUp: 'Up',
	ArrowDown: 'Down',
	ArrowLeft: 'Left',
	ArrowRight: 'Right',
	PrintScreen: 'Print',
	Pause: 'Pause',
	ScrollLock: 'Scroll_Lock',
	ContextMenu: 'Menu',
	Escape: 'Escape',
	Minus: 'minus',
	Equal: 'equal',
	BracketLeft: 'bracketleft',
	BracketRight: 'bracketright',
	Backslash: 'backslash',
	Semicolon: 'semicolon',
	Quote: 'apostrophe',
	Comma: 'comma',
	Period: 'period',
	Slash: 'slash',
	Backquote: 'grave',
	IntlBackslash: 'less',
	NumpadAdd: 'KP_Add',
	NumpadSubtract: 'KP_Subtract',
	NumpadMultiply: 'KP_Multiply',
	NumpadDivide: 'KP_Divide',
	NumpadDecimal: 'KP_Decimal',
	AudioVolumeUp: 'XF86AudioRaiseVolume',
	AudioVolumeDown: 'XF86AudioLowerVolume',
	AudioVolumeMute: 'XF86AudioMute',
	MediaPlayPause: 'XF86AudioPlay',
	MediaStop: 'XF86AudioStop',
	MediaTrackNext: 'XF86AudioNext',
	MediaTrackPrevious: 'XF86AudioPrev',
	LaunchMail: 'XF86Mail',
	LaunchApp2: 'XF86Calculator',
	BrowserSearch: 'XF86Search',
	BrowserHome: 'XF86HomePage',
	Eject: 'XF86Eject'
};
function keyName(code: string) {
	if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
	if (/^Digit\d$/.test(code)) return code.slice(5);
	if (/^Numpad\d$/.test(code)) return `KP_${code.slice(6)}`;
	if (/^F\d{1,2}$/.test(code)) return code;
	return CODES[code] ?? null;
}

export function fromEvent(event: KeyboardEvent) {
	const key = keyName(event.code);
	if (!key) return null;
	const modifiers = [
		[event.metaKey, '<Super>'],
		[event.ctrlKey, '<Control>'],
		[event.altKey, '<Alt>'],
		[event.shiftKey, '<Shift>']
	] as const;
	return (
		modifiers
			.filter(([held]) => held)
			.map(([, text]) => text)
			.join('') + key
	);
}
