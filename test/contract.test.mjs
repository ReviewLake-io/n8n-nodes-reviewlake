// The nodes against the public OpenAPI file, so a change in the API shows up here.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import { ReviewLake, ReviewLakeTrigger } from './helpers.mjs';

const SOURCE = process.env.REVIEWLAKE_OPENAPI ?? 'https://docs.reviewlake.io/openapi.json';
const { properties } = new ReviewLake().description;
let spec;

before(async () => {
	spec = SOURCE.startsWith('https://')
		? await (await fetch(SOURCE)).json()
		: JSON.parse(await readFile(SOURCE, 'utf8'));
});

const options = (name, resource) =>
	properties
		.find((p) => p.name === name && p.displayOptions.show.resource.includes(resource))
		.options.map((o) => o.name);

function assertDocumented(names, documented) {
	for (const name of names) assert.ok(documented.includes(name), name);
}

test('every filter and field is documented', () => {
	const query = (path) => spec.paths[path].get.parameters.map((p) => p.name);
	const fields = (schema) => Object.keys(spec.components.schemas[schema].properties);
	assertDocumented(options('filters', 'review'), query('/v1/reviews'));
	assertDocumented(options('filters', 'location'), query('/v1/locations'));
	assertDocumented(options('additionalFields', 'location'), fields('LocationCreate'));
	assertDocumented(options('updateFields', 'location'), fields('LocationUpdate'));
	assertDocumented(['change'], query('/v1/jobs/{job_id}/reviews'));
	assert.ok(spec.paths['/v1/locations/{location_id}/refresh'].post);
});

test('the trigger offers every event', () => {
	const offered = new ReviewLakeTrigger().description.properties
		.find((p) => p.name === 'events')
		.options.map((o) => o.value);
	const documented = Object.keys(spec.webhooks).filter((name) => name !== 'ping');
	assert.deepEqual(offered.sort(), documented.sort());
});
