export const BLOCKS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'UL', 'OL', 'TABLE', 'TR', 'HR']);
const CELLS = new Set(['TD', 'TH']);
const UNREAD = new Set(['STYLE', 'SCRIPT', 'TITLE', 'IMG']);

interface Around {
	quotes: number;
	preformatted: boolean;
}

/** Plain text put together line by line, with a `>` before each line for every quote around it. */
class Lines {
	private readonly done: string[] = [];
	private line: string | null = null;
	private marker = false;

	write(text: string, { quotes, preformatted }: Around) {
		if (preformatted) return this.writeLines(text, quotes);
		const collapsed = text.replace(/[ \t\r\n]+/g, ' ');
		const added = this.line === null || this.line.endsWith(' ') ? collapsed.replace(/^ /, '') : collapsed;
		if (added) this.add(added, quotes);
	}

	mark(marker: string, quotes: number) {
		this.add(marker, quotes);
		this.marker = true;
	}

	/** Starts the next text on a line of its own, unless a list marker is waiting for it. */
	open() {
		if (!this.marker) this.close();
	}

	close() {
		if (this.line !== null) this.end();
	}

	break(quotes: number) {
		if (this.line === null) this.add('', quotes);
		this.end();
	}

	gap() {
		if (this.line !== null && !this.line.endsWith(' ')) this.line += ' ';
	}

	toString() {
		this.close();
		return this.done.join('\n').replace(/\u00a0/g, ' ').replace(/^\s*\n/, '').trimEnd();
	}

	private writeLines(text: string, quotes: number) {
		text.split('\n').forEach((line, index) => {
			if (index > 0) this.break(quotes);
			if (line) this.add(line, quotes);
		});
	}

	private add(text: string, quotes: number) {
		if (this.line === null) this.line = quotes ? '>'.repeat(quotes) + (text && !text.startsWith('>') ? ' ' : '') : '';
		this.line += text;
		this.marker = false;
	}

	private end() {
		const line = this.line!;
		const blank = /^>*$/.test(line);
		if (!blank || this.done.at(-1) !== line) this.done.push(line);
		this.line = null;
		this.marker = false;
	}
}

function marker(item: HTMLElement) {
	const list = item.parentElement;
	return list?.tagName === 'OL' ? `${[...list.children].indexOf(item) + 1}. ` : '- ';
}

export function toText(root: Node): string {
	const lines = new Lines();
	const walk = (node: Node, around: Around) => {
		if (node.nodeType === Node.TEXT_NODE) return lines.write((node as Text).data, around);
		if (!(node instanceof HTMLElement)) return;
		const tag = node.tagName;
		if (UNREAD.has(tag) || node.style.display === 'none') return;
		if (tag === 'BR') return lines.break(around.quotes);
		const block = BLOCKS.has(tag);
		const inside = {
			quotes: around.quotes + (tag === 'BLOCKQUOTE' ? 1 : 0),
			preformatted: around.preformatted || tag === 'PRE' || node.style.whiteSpace.startsWith('pre')
		};
		if (block) lines.open();
		if (tag === 'LI') lines.mark(marker(node), inside.quotes);
		node.childNodes.forEach((child) => walk(child, inside));
		if (tag === 'A') {
			const href = node.getAttribute('href') ?? '';
			const shown = node.textContent?.trim();
			if (href && shown && href !== shown && !href.startsWith('mailto:')) lines.write(` <${href}>`, around);
		}
		if (CELLS.has(tag)) lines.gap();
		if (block) lines.close();
	};
	walk(root, { quotes: 0, preformatted: false });
	return lines.toString();
}

/** The quoted mail as text. Its HTML is read without loading or running anything in it. */
export const quotedText = (html: string) => toText(new DOMParser().parseFromString(html, 'text/html').body);
