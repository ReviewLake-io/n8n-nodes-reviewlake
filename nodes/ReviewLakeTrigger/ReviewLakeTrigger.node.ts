import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
	type JsonObject,
} from 'n8n-workflow';
import { apiRequest } from '../transport';
import { verifySignature } from './signature';

export class ReviewLakeTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ReviewLake Trigger',
		name: 'reviewLakeTrigger',
		icon: {
			light: 'file:../../icons/reviewlake.svg',
			dark: 'file:../../icons/reviewlake.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{ $parameter["events"].join(", ") }}',
		description: 'Starts the workflow when a location gets new or updated reviews',
		defaults: { name: 'ReviewLake Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'reviewLakeApi', required: true }],
		webhooks: [
			{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' },
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['reviews.new'],
				options: [
					{
						name: 'History Loaded',
						value: 'listing.history_loaded',
						description: "A new listing's past reviews finished loading",
					},
					{
						name: 'Listing Failed',
						value: 'listing.failed',
						description: 'A listing failed 3 checks in a row, for example because its page is gone',
					},
					{
						name: 'New Reviews',
						value: 'reviews.new',
						description: 'A check found new reviews',
					},
					{
						name: 'Updated Reviews',
						value: 'reviews.updated',
						description: 'Reviews were edited or got an owner reply',
					},
				],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Split Out Reviews',
						name: 'splitReviews',
						type: 'boolean',
						default: true,
						description:
							"Whether to return one item per review instead of one per event. An event carries up to 100 reviews: when 'has_more' is true, get them all with the ReviewLake node (Job > Get Many Reviews).",
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const { webhookId, secret } = this.getWorkflowStaticData('node');
				if (!webhookId || !secret) return false;
				const { data } = await apiRequest.call(this, 'GET', '/webhooks');
				const events = this.getNodeParameter('events') as string[];
				return (data as IDataObject[]).some(
					(webhook) =>
						webhook.webhook_id === webhookId &&
						webhook.enabled === true &&
						webhook.url === this.getNodeWebhookUrl('default') &&
						sameItems(webhook.events as string[], events),
				);
			},

			async create(this: IHookFunctions): Promise<boolean> {
				await removeWebhook.call(this);
				const webhook = await apiRequest.call(this, 'POST', '/webhooks', {
					body: {
						url: this.getNodeWebhookUrl('default'),
						events: this.getNodeParameter('events') as string[],
					},
				});
				const saved = this.getWorkflowStaticData('node');
				saved.webhookId = webhook.webhook_id;
				saved.secret = webhook.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				await removeWebhook.call(this);
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const { rawBody } = this.getRequestObject();
		const signature = this.getHeaderData()['reviewlake-signature'];
		const { secret } = this.getWorkflowStaticData('node');
		if (!verifySignature(rawBody, signature, secret)) {
			this.getResponseObject().status(400).send('Invalid signature').end();
			return { noWebhookResponse: true };
		}

		const event = this.getBodyData();
		if (event.event_type === 'ping') return { webhookResponse: 'OK' };

		const data = event.data as IDataObject;
		if (!this.getNodeParameter('options.splitReviews', false) || !Array.isArray(data.reviews)) {
			return { workflowData: [this.helpers.returnJsonArray(event)] };
		}
		const { event_id, event_type } = event;
		const reviews = (data.reviews as IDataObject[]).map((review) => ({
			...review,
			event_id,
			event_type,
			has_more: data.has_more,
		}));
		return { workflowData: [this.helpers.returnJsonArray(reviews)] };
	}
}

async function removeWebhook(this: IHookFunctions): Promise<void> {
	const saved = this.getWorkflowStaticData('node');
	if (saved.webhookId) {
		const path = `/webhooks/${encodeURIComponent(saved.webhookId as string)}`;
		try {
			await apiRequest.call(this, 'DELETE', path);
		} catch (error) {
			// Someone already deleted it, for example in the dashboard.
			if ((error as NodeApiError).httpCode !== '404') {
				throw new NodeApiError(this.getNode(), error as JsonObject);
			}
		}
	}
	delete saved.webhookId;
	delete saved.secret;
}

function sameItems(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((item) => b.includes(item));
}
