import type { IDataObject } from 'n8n-workflow';

/** The ten fields most workflows need. */
export function simplifyReview(review: IDataObject): IDataObject {
	const replies = (review.owner_responses ?? []) as IDataObject[];
	return {
		review_id: review.review_id,
		publisher: review.publisher,
		rating: review.rating,
		text: review.text,
		author_name: review.author_name,
		posted_at: review.posted_at,
		owner_reply: replies.length ? replies[replies.length - 1].text : null,
		location_id: review.location_id,
		client_reference_id: review.client_reference_id,
		updated_at: review.updated_at,
	};
}

/** The date picker gives a local time without a zone: read it in the workflow's time zone. */
export function toUtc(value: unknown, timeZone: string): string {
	const text = String(value);
	const local = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?))?$/.exec(text);
	if (!local) return new Date(text).toISOString();
	const asUtc = new Date(`${local[1]}T${local[2] ?? '00:00'}Z`);
	const zone = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
		.formatToParts(asUtc)
		.find((part) => part.type === 'timeZoneName')?.value;
	const [, sign, hours, minutes] = /([+-])(\d\d):(\d\d)/.exec(zone ?? '') ?? [];
	const offset = sign ? Number(`${sign}1`) * (Number(hours) * 60 + Number(minutes)) : 0;
	return new Date(asUtc.getTime() - offset * 60_000).toISOString();
}
