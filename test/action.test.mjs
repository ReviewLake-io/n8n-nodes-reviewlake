import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ReviewLake, context, httpError, page, toUtc } from './helpers.mjs';

const execute = (ctx) => new ReviewLake().execute.call(ctx);
const reviews = { resource: 'review', operation: 'getAll', filters: {}, simplify: false };

test('gets reviews page by page, up to the limit', async () => {
	const ctx = context({ ...reviews, limit: 501, locationId: 'loc_1' }, [
		page(
			Array.from({ length: 500 }, (_, n) => `rev_${n}`),
			'abc',
		),
		page(['rev_500'], 'def'),
	]);
	const [items] = await execute(ctx);
	assert.equal(items.length, 501);
	assert.deepEqual(items[0], { json: { review_id: 'rev_0' }, pairedItem: { item: 0 } });
	assert.equal(ctx.requests[0].url, 'https://api.reviewlake.io/v1/reviews');
	assert.equal(ctx.requests[0].credential, 'reviewLakeApi');
	assert.deepEqual(ctx.requests[0].qs, { order: 'desc', location_id: 'loc_1', limit: 500 });
	assert.deepEqual(ctx.requests[1].qs, {
		order: 'desc',
		location_id: 'loc_1',
		limit: 1,
		cursor: 'abc',
	});
});

test('returns all reviews of every location', async () => {
	const ctx = context({ ...reviews, returnAll: true }, [page(['rev_1'], 'abc'), page(['rev_2'])]);
	assert.equal((await execute(ctx))[0].length, 2);
	assert.equal('location_id' in ctx.requests[0].qs, false);
});

test('sends filters, with times in UTC', async () => {
	const filters = {
		publisher: 'tripadvisor.com',
		rating: 1,
		client_reference_id: '',
		updated_since: '2026-12-01T05:00:00',
	};
	const ctx = context({ ...reviews, returnAll: true, filters }, [page([])]);
	await execute(ctx);
	assert.deepEqual(ctx.requests[0].qs, {
		order: 'asc',
		publisher: 'tripadvisor.com',
		rating: 1,
		updated_since: '2026-12-01T00:00:00.000Z',
		limit: 500,
	});
});

test('reads a time without a zone in the zone of the workflow', () => {
	const cases = [
		['2026-07-01T12:00:00', 'America/New_York', '2026-07-01T16:00:00.000Z'],
		['2026-12-01 12:00', 'America/New_York', '2026-12-01T17:00:00.000Z'],
		['2026-12-01', 'Asia/Kolkata', '2026-11-30T18:30:00.000Z'],
		['2026-12-01T12:00:00', 'UTC', '2026-12-01T12:00:00.000Z'],
		['2026-12-01T12:00:00Z', 'Asia/Kolkata', '2026-12-01T12:00:00.000Z'],
		['2026-12-01T12:00:00.000+02:00', 'Asia/Kolkata', '2026-12-01T10:00:00.000Z'],
	];
	for (const [value, zone, expected] of cases) assert.equal(toUtc(value, zone), expected, value);
});

test('simplifies a review to ten fields', async () => {
	const review = {
		review_id: 'rev_1',
		rating: 5,
		location_metadata: {},
		owner_responses: [{ text: 'Old' }, { text: 'Thank you!' }],
	};
	const ctx = context({ ...reviews, simplify: true, limit: 1 }, [
		{ data: [review], has_more: false, next_cursor: null },
	]);
	const [[{ json }]] = await execute(ctx);
	assert.equal(Object.keys(json).length, 10);
	assert.equal(json.owner_reply, 'Thank you!');
	assert.equal('location_metadata' in json, false);
});

test("gets a job's reviews", async () => {
	const params = { resource: 'job', operation: 'getReviews', jobId: ' job_1 ', change: 'updated' };
	const ctx = context({ ...params, returnAll: true, simplify: false }, [page(['rev_1'])]);
	await execute(ctx);
	assert.equal(ctx.requests[0].url, 'https://api.reviewlake.io/v1/jobs/job_1/reviews');
	assert.deepEqual(ctx.requests[0].qs, { change: 'updated', limit: 500 });
});

test('creates a location without empty fields', async () => {
	const listing = { publisher: 'booking.com', url: 'https://www.booking.com/hotel/x.html' };
	const ctx = context(
		{
			resource: 'location',
			operation: 'create',
			listings: { listing: [listing] },
			additionalFields: {
				name: '',
				client_reference_id: 'hotel-042',
				address: { value: { line1: 'MG Road 14', city: 'Kochi', country: 'IN', state: '' } },
				metadata: { pair: [{ key: 'crm_id', value: 'A-991' }] },
			},
		},
		[{ location_id: 'loc_1' }],
	);
	assert.equal((await execute(ctx))[0][0].json.location_id, 'loc_1');
	assert.deepEqual(ctx.requests[0].body, {
		client_reference_id: 'hotel-042',
		listings: [listing],
		address: { line1: 'MG Road 14', city: 'Kochi', country: 'IN' },
		metadata: { crm_id: 'A-991' },
	});
});

test('updates, checks and deletes a location', async () => {
	const at = (operation, more) => ({
		resource: 'location',
		operation,
		locationId: 'loc_1',
		...more,
	});
	const update = context(at('update', { updateFields: { paused: true } }), [{}]);
	await execute(update);
	assert.deepEqual(
		[update.requests[0].method, update.requests[0].body],
		['PATCH', { paused: true }],
	);

	const refresh = context(at('refresh'), [{ data: [{ job_id: 'job_1' }] }]);
	assert.equal((await execute(refresh))[0][0].json.job_id, 'job_1');

	const remove = context(at('delete'), ['']);
	assert.deepEqual((await execute(remove))[0][0].json, { deleted: true });
	assert.equal(remove.requests[0].url, 'https://api.reviewlake.io/v1/locations/loc_1');
});

test('an empty ID never becomes another request', async () => {
	const ctx = context({ resource: 'location', operation: 'delete', locationId: '' });
	await assert.rejects(execute(ctx), /'locationId' parameter is empty/);
	assert.equal(ctx.requests.length, 0);
});

test("shows the API's own message, or passes it on", async () => {
	const failure = () =>
		httpError(404, { message: 'No location "loc_1".', code: 'not_found', request_id: 'req_1' });
	const params = { resource: 'location', operation: 'get', locationId: 'loc_1' };
	await assert.rejects(execute(context(params, [failure()])), (error) => {
		assert.equal(error.message, 'No location "loc_1".');
		assert.match(error.description, /not_found.*req_1/);
		assert.equal(error.httpCode, '404');
		return true;
	});
	const [items] = await execute(context(params, [failure()], { continueOnFail: () => true }));
	assert.deepEqual(items, [{ json: { error: 'No location "loc_1".' }, pairedItem: { item: 0 } }]);
});

test('finds locations by name, own ID or our ID', async () => {
	const data = [
		{ location_id: 'loc_1', name: 'Harbour View Hotel', client_reference_id: 'hotel-042' },
		{ location_id: 'loc_2', name: null, client_reference_id: null },
	];
	const search = async (filter) => {
		const { searchLocations } = new ReviewLake().methods.listSearch;
		return (await searchLocations.call(context({}, [{ data }]), filter)).results;
	};
	assert.equal((await search()).length, 2);
	assert.deepEqual(await search('HOTEL-042'), [
		{ name: 'Harbour View Hotel · hotel-042', value: 'loc_1' },
	]);
	assert.deepEqual(await search('loc_2'), [{ name: 'loc_2', value: 'loc_2' }]);
});
