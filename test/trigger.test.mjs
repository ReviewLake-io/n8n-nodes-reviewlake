import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { ReviewLakeTrigger, context, httpError } from './helpers.mjs';

const SECRET = 'rl_whsec_test';
const URL = 'https://n8n.example/webhook/1';
const { checkExists, create, delete: remove } = new ReviewLakeTrigger().webhookMethods.default;

function hook(saved, replies) {
	return context({ events: ['reviews.new', 'reviews.updated'] }, replies, {
		getNodeWebhookUrl: () => URL,
		getWorkflowStaticData: () => saved,
	});
}

test('creates the webhook and keeps its secret', async () => {
	const saved = {};
	const ctx = hook(saved, [{ webhook_id: 'wh_1', secret: SECRET }]);
	assert.equal(await checkExists.call(ctx), false);
	assert.equal(await create.call(ctx), true);
	assert.deepEqual(ctx.requests[0].body, { url: URL, events: ['reviews.new', 'reviews.updated'] });
	assert.deepEqual(saved, { webhookId: 'wh_1', secret: SECRET });
});

test('keeps a webhook that still matches', async () => {
	const webhook = {
		webhook_id: 'wh_1',
		url: URL,
		enabled: true,
		events: ['reviews.updated', 'reviews.new'],
	};
	const exists = (change) =>
		checkExists.call(
			hook({ webhookId: 'wh_1', secret: SECRET }, [{ data: [{ ...webhook, ...change }] }]),
		);
	assert.equal(await exists({}), true);
	assert.equal(await exists({ events: ['reviews.new'] }), false);
	assert.equal(await exists({ enabled: false }), false);
	assert.equal(await exists({ url: 'https://old.example' }), false);
	assert.equal(await exists({ webhook_id: 'wh_2' }), false);
});

test('replaces a webhook that no longer matches', async () => {
	const saved = { webhookId: 'wh_1', secret: 'old' };
	const ctx = hook(saved, ['', { webhook_id: 'wh_2', secret: SECRET }]);
	await create.call(ctx);
	assert.deepEqual(
		ctx.requests.map((r) => r.method),
		['DELETE', 'POST'],
	);
	assert.deepEqual(saved, { webhookId: 'wh_2', secret: SECRET });
});

test('deletes the webhook, even if it is already gone', async () => {
	const gone = httpError(404, { message: 'No webhook "wh_1".', code: 'not_found' });
	for (const reply of ['', gone]) {
		const saved = { webhookId: 'wh_1', secret: SECRET };
		assert.equal(await remove.call(hook(saved, [reply])), true);
		assert.deepEqual(saved, {});
	}
	const saved = { webhookId: 'wh_1', secret: SECRET };
	const down = httpError(500, { message: 'Down.', code: 'internal' });
	await assert.rejects(remove.call(hook(saved, [down])), /Down/);
	assert.equal(saved.webhookId, 'wh_1');
});

async function receive(
	event,
	{ params = {}, age = 0, secret = SECRET, saved = { secret: SECRET } } = {},
) {
	const rawBody = Buffer.from(JSON.stringify(event));
	const t = Math.floor(Date.now() / 1000) - age;
	const v1 = createHmac('sha256', secret).update(`${t}.`).update(rawBody).digest('hex');
	const sent = {};
	const response = {
		status: (code) => Object.assign(sent, { code }) && response,
		send: () => response,
		end: () => response,
	};
	const ctx = context(params, [], {
		getRequestObject: () => ({ rawBody }),
		getHeaderData: () => ({ 'reviewlake-signature': `t=${t},v1=${v1}` }),
		getWorkflowStaticData: () => saved,
		getResponseObject: () => response,
		getBodyData: () => event,
	});
	return { sent, result: await new ReviewLakeTrigger().webhook.call(ctx) };
}

const event = {
	event_id: 'evt_1',
	event_type: 'reviews.new',
	data: { has_more: true, reviews: [{ review_id: 'rev_1' }, { review_id: 'rev_2' }] },
};

test('passes the event on', async () => {
	const { result } = await receive(event);
	assert.deepEqual(result.workflowData, [[{ json: event }]]);
});

test('splits the event into reviews', async () => {
	const { result } = await receive(event, { params: { options: { splitReviews: true } } });
	assert.deepEqual(result.workflowData[0][1].json, {
		review_id: 'rev_2',
		event_id: 'evt_1',
		event_type: 'reviews.new',
		has_more: true,
	});
	const failed = { ...event, event_type: 'listing.failed', data: { error_message: 'Gone' } };
	const other = await receive(failed, { params: { options: { splitReviews: true } } });
	assert.deepEqual(other.result.workflowData, [[{ json: failed }]]);
});

test('answers a test event without starting the workflow', async () => {
	const { result } = await receive({ event_type: 'ping', data: {} });
	assert.equal(result.workflowData, undefined);
});

test('refuses a wrong or old signature, or one it cannot check', async () => {
	for (const options of [{ secret: 'another' }, { age: 301 }, { saved: {} }]) {
		const { sent, result } = await receive(event, options);
		assert.equal(sent.code, 400);
		assert.deepEqual(result, { noWebhookResponse: true });
	}
});
