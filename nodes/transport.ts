import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const BASE_URL = 'https://api.reviewlake.io/v1';
const MAX_PAGE = 500;

type Context = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	{ qs, body, itemIndex }: { qs?: IDataObject; body?: IDataObject; itemIndex?: number } = {},
): Promise<IDataObject> {
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'reviewLakeApi', {
			method,
			url: `${BASE_URL}${path}`,
			qs,
			body,
			json: true,
		})) as IDataObject;
	} catch (error) {
		const { message, description } = explain(error);
		const apiError = new NodeApiError(this.getNode(), error as JsonObject, { itemIndex, message });
		// n8n fills the description with the message again, so ours goes in afterwards.
		if (description) apiError.description = description;
		throw apiError;
	}
}

/** Reads a list endpoint page by page, until `limit` items or the end. */
export async function apiRequestAll(
	this: Context,
	path: string,
	qs: IDataObject,
	{ limit = Infinity, itemIndex }: { limit?: number; itemIndex?: number } = {},
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let cursor: string | null = null;
	do {
		const page: IDataObject = await apiRequest.call(this, 'GET', path, {
			qs: {
				...qs,
				limit: Math.min(MAX_PAGE, limit - items.length),
				...(cursor && { cursor }),
			},
			itemIndex,
		});
		for (const item of page.data as IDataObject[]) items.push(item);
		cursor = page.has_more ? (page.next_cursor as string | null) : null;
	} while (cursor && items.length < limit);
	return items;
}

/** The API's own message, e.g. "No location "loc_…" in this account.", in place of a bare status. */
function explain(error: unknown): { message?: string; description?: string } {
	const { response, context } = (error ?? {}) as {
		response?: { data?: unknown };
		context?: { data?: unknown };
	};
	const data = (response?.data ?? context?.data) as { error?: IDataObject } | undefined;
	const detail = data?.error;
	if (typeof detail?.message !== 'string') return {};
	const parts = [
		detail.code && `Code: ${detail.code}`,
		detail.param && `Field: ${detail.param}`,
		detail.request_id && `Request ID: ${detail.request_id}`,
	];
	return { message: detail.message, description: parts.filter(Boolean).join('. ') };
}
