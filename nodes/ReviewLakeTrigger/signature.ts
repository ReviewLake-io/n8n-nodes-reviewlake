import { createHmac, timingSafeEqual } from 'crypto';

const TOLERANCE_SECONDS = 300;

/** Whether `ReviewLake-Signature: t=<seconds>,v1=<hex>` matches the raw body and is recent. */
export function verifySignature(rawBody: unknown, signature: unknown, secret: unknown): boolean {
	if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string') return false;
	if (typeof secret !== 'string' || !secret) return false;
	const [, timestamp, digest] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(signature) ?? [];
	if (!timestamp) return false;
	const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
	const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) <= TOLERANCE_SECONDS;
	return fresh && timingSafeEqual(expected, Buffer.from(digest, 'hex'));
}
