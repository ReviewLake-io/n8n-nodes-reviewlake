import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const { ReviewLake } = require('../dist/nodes/ReviewLake/ReviewLake.node.js');
export const {
	ReviewLakeTrigger,
} = require('../dist/nodes/ReviewLakeTrigger/ReviewLakeTrigger.node.js');
export const { toUtc } = require('../dist/nodes/ReviewLake/format.js');

/** The parts of n8n's context the nodes use. `replies` answer the requests in order. */
export function context(params = {}, replies = [], extra = {}) {
	const requests = [];
	const get = (name, fallback) =>
		name.split('.').reduce((value, key) => value?.[key], params) ?? fallback;
	return {
		requests,
		getInputData: () => [{ json: {} }],
		getNode: () => ({ name: 'ReviewLake', type: 'reviewLake', typeVersion: 1, parameters: {} }),
		getTimezone: () => 'Asia/Karachi',
		getNodeParameter: (name, a, b) => get(name, typeof a === 'number' ? b : a),
		continueOnFail: () => false,
		helpers: {
			returnJsonArray: (data) => [data].flat().map((json) => ({ json })),
			async httpRequestWithAuthentication(credential, options) {
				requests.push({ credential, ...options });
				const reply = replies.shift();
				if (reply instanceof Error) throw reply;
				return reply;
			},
		},
		...extra,
	};
}

/** An HTTP error as n8n hands it over. */
export function httpError(status, error) {
	return Object.assign(new Error(`Request failed with status code ${status}`), {
		response: { status, data: { error } },
	});
}

export const page = (ids, cursor = null) => ({
	data: ids.map((review_id) => ({ review_id })),
	has_more: cursor !== null,
	next_cursor: cursor,
});
