const FRESH_UNTIL = 'fresh-until';
const FAILURE_SECONDS = 60;

interface Lifetime {
	fresh: number;
	kept: number;
}

export const refused = (status: number, reason: string) => new Response(reason, { status, headers: { 'cache-control': 'no-store' } });

function keep(address: string, seconds: number, response: Response) {
	response.headers.set('cache-control', `public, max-age=${seconds}`);
	return caches.default.put(address, response);
}

export async function shared(address: string, { fresh, kept }: Lifetime, context: ExecutionContext, ask: () => Promise<object>) {
	const last = await caches.default.match(address);
	const left = Math.ceil((Number(last?.headers.get(FRESH_UNTIL)) - Date.now()) / 1000);
	if (last && left > 0) return new Response(last.body, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${left}` } });

	const failure = `${address}/failure`;
	if (!(await caches.default.match(failure))) {
		try {
			const answer = await ask();
			context.waitUntil(keep(address, kept, Response.json(answer, { headers: { [FRESH_UNTIL]: String(Date.now() + fresh * 1000) } })));
			return Response.json(answer, { headers: { 'cache-control': `public, max-age=${fresh}` } });
		} catch (error) {
			console.error(new URL(address).pathname, error);
			context.waitUntil(keep(failure, FAILURE_SECONDS, new Response('failed')));
		}
	}
	if (last) return new Response(last.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
	return refused(502, 'The source did not answer.');
}
