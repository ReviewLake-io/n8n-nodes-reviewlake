import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodeListSearchResult,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';
import { apiRequest } from '../transport';
import { run } from './actions';
import { jobProperties, locationProperties, reviewProperties } from './descriptions';

export class ReviewLake implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ReviewLake',
		name: 'reviewLake',
		icon: {
			light: 'file:../../icons/reviewlake.svg',
			dark: 'file:../../icons/reviewlake.dark.svg',
		},
		group: ['input'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description: 'Get reviews from Google, Tripadvisor, Booking.com and 50+ review sites',
		defaults: { name: 'ReviewLake' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'reviewLakeApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Job', value: 'job' },
					{ name: 'Location', value: 'location' },
					{ name: 'Review', value: 'review' },
				],
				default: 'review',
			},
			...reviewProperties,
			...locationProperties,
			...jobProperties,
		],
	};

	methods = {
		listSearch: {
			async searchLocations(
				this: ILoadOptionsFunctions,
				filter?: string,
			): Promise<INodeListSearchResult> {
				const page = await apiRequest.call(this, 'GET', '/locations', { qs: { limit: 500 } });
				const locations = page.data as IDataObject[];
				const needle = (filter ?? '').toLowerCase();
				return {
					results: locations
						.map((location) => ({
							name: [location.name ?? location.location_id, location.client_reference_id]
								.filter(Boolean)
								.join(' · '),
							value: location.location_id as string,
						}))
						.filter(({ name, value }) => `${name} ${value}`.toLowerCase().includes(needle)),
				};
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const output: INodeExecutionData[] = [];
		for (let i = 0; i < items.length; i++) {
			try {
				const results = await run.call(this, i);
				output.push(...results.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) {
					throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
				}
				output.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [output];
	}
}
