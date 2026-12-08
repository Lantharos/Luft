import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const inline = (text: string) =>
	text
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/[<>{}|]/g, (character) => `&#${character.charCodeAt(0)};`);

export const code = (text: string) => `\`${text}\``;

export function table(head: string[], rows: string[][]): string {
	if (rows.length === 0) return '';
	return [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');
}

export function writePage(directory: string, slug: string, title: string, description: string, sections: string[]) {
	mkdirSync(directory, { recursive: true });
	const frontmatter = ['---', `title: ${JSON.stringify(title)}`, `description: ${JSON.stringify(description)}`, '---'].join('\n');
	writeFileSync(join(directory, `${slug}.md`), `${frontmatter}\n\n${sections.filter(Boolean).join('\n\n')}\n`);
}
