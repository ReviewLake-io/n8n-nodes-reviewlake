import { NodeOperationError, type IDataObject, type IExecuteFunctions } from 'n8n-workflow';
import { apiRequest, apiRequestAll } from '../transport';
import { simplifyReview, toUtc } from './format';

export async function run(this: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const resource = this.getNodeParameter('resource', i) as string;
	const operation = this.getNodeParameter('operation', i) as string;
	const action = `${resource}.${operation}`;

	switch (action) {
		case 'review.getAll': {
			const filters = this.getNodeParameter('filters', i) as IDataObject;
			const location = this.getNodeParameter('locationId', i, '', { extractValue: true });
			const { since, updated_since: updatedSince, ...exact } = filters;
			const zone = this.getTimezone();
			const qs: IDataObject = {
				order: updatedSince ? 'asc' : 'desc',
				...filled(exact),
				...(since ? { since: toUtc(since, zone) } : {}),
				...(updatedSince ? { updated_since: toUtc(updatedSince, zone) } : {}),
				...(location ? { location_id: location as string } : {}),
			};
			return simplified.call(
				this,
				i,
				await apiRequestAll.call(this, '/reviews', qs, {
					limit: limitOf.call(this, i),
					itemIndex: i,
				}),
			);
		}

		case 'job.get':
			return [
				await apiRequest.call(this, 'GET', `/jobs/${id.call(this, 'jobId', i)}`, { itemIndex: i }),
			];

		case 'job.getReviews': {
			const reviews = await apiRequestAll.call(
				this,
				`/jobs/${id.call(this, 'jobId', i)}/reviews`,
				{ change: this.getNodeParameter('change', i) as string },
				{ limit: limitOf.call(this, i), itemIndex: i },
			);
			return simplified.call(this, i, reviews);
		}

		case 'location.create': {
			const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
			const listings = this.getNodeParameter('listings.listing', i, []) as IDataObject[];
			if (listings.length === 0) {
				throw new NodeOperationError(this.getNode(), 'Add at least one listing', { itemIndex: i });
			}
			const { address, metadata, ...fields } = extra;
			const where = (address as { value?: IDataObject } | undefined)?.value;
			const body: IDataObject = {
				...filled(fields),
				listings,
				...(where && { address: filled(where) }),
				...(metadata ? { metadata: pairs(metadata as IDataObject) } : {}),
			};
			return [await apiRequest.call(this, 'POST', '/locations', { body, itemIndex: i })];
		}

		case 'location.getAll': {
			const filters = this.getNodeParameter('filters', i) as IDataObject;
			const limit = Math.min(limitOf.call(this, i), 500);
			const page = await apiRequest.call(this, 'GET', '/locations', {
				qs: { ...filled(filters), limit },
				itemIndex: i,
			});
			return page.data as IDataObject[];
		}

		case 'location.get':
			return [await apiRequest.call(this, 'GET', locationPath.call(this, i), { itemIndex: i })];

		case 'location.update': {
			const { metadata, ...fields } = this.getNodeParameter('updateFields', i) as IDataObject;
			const body: IDataObject = {
				...fields,
				...(metadata ? { metadata: pairs(metadata as IDataObject) } : {}),
			};
			return [
				await apiRequest.call(this, 'PATCH', locationPath.call(this, i), { body, itemIndex: i }),
			];
		}

		case 'location.delete':
			await apiRequest.call(this, 'DELETE', locationPath.call(this, i), { itemIndex: i });
			return [{ deleted: true }];

		case 'location.refresh': {
			const page = await apiRequest.call(this, 'POST', `${locationPath.call(this, i)}/refresh`, {
				body: {},
				itemIndex: i,
			});
			return page.data as IDataObject[];
		}

		default:
			throw new NodeOperationError(this.getNode(), `Unknown operation "${action}"`, {
				itemIndex: i,
			});
	}
}

function id(this: IExecuteFunctions, name: string, i: number): string {
	const value = String(this.getNodeParameter(name, i, '', { extractValue: true }) ?? '').trim();
	if (!value) {
		throw new NodeOperationError(this.getNode(), `The '${name}' parameter is empty`, {
			itemIndex: i,
		});
	}
	return encodeURIComponent(value);
}

function locationPath(this: IExecuteFunctions, i: number): string {
	return `/locations/${id.call(this, 'locationId', i)}`;
}

function limitOf(this: IExecuteFunctions, i: number): number {
	return this.getNodeParameter('returnAll', i)
		? Infinity
		: (this.getNodeParameter('limit', i) as number);
}

function simplified(this: IExecuteFunctions, i: number, reviews: IDataObject[]): IDataObject[] {
	return this.getNodeParameter('simplify', i) ? reviews.map(simplifyReview) : reviews;
}

function filled(fields: IDataObject): IDataObject {
	return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== ''));
}

function pairs(metadata: IDataObject): IDataObject {
	const list = (metadata.pair ?? []) as Array<{ key: string; value: string }>;
	return Object.fromEntries(list.map(({ key, value }) => [key, value]));
}
