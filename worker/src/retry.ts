/**
 * A statement D1 may refuse for a moment: a ten-second window spent by a heavy statement before
 * it, or a database briefly restarting. Try it again a few times with a short wait; the hourly
 * catch-up of the digest is the longer stop for anything that is still refused after these.
 */
export async function retry<T>(run: () => Promise<T>, tries = 3): Promise<T> {
	let last: unknown;
	for (let attempt = 0; attempt < tries; attempt++) {
		try {
			return await run();
		} catch (error) {
			last = error;
			if (attempt + 1 < tries) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
		}
	}
	throw last instanceof Error ? last : new Error(String(last));
}
