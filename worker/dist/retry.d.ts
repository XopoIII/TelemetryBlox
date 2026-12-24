/**
 * A statement D1 may refuse for a moment: a ten-second window spent by a heavy statement before
 * it, or a database briefly restarting. Try it again a few times with a short wait; the hourly
 * catch-up of the digest is the longer stop for anything that is still refused after these.
 */
export declare function retry<T>(run: () => Promise<T>, tries?: number): Promise<T>;
