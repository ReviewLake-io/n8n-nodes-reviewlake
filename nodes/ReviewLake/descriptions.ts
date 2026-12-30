import type { INodeProperties } from 'n8n-workflow';

const SITES = [
	['2GIS', '2gis.com'],
	['Agoda', 'agoda.com'],
	['Airbnb', 'airbnb.com'],
	['App Store', 'apps.apple.com'],
	['Booking.com', 'booking.com'],
	['DoorDash', 'doordash.com'],
	['Expedia', 'expedia.com'],
	['Google', 'maps.google.com'],
	['Google Play', 'play.google.com'],
	['Grubhub', 'grubhub.com'],
	['HolidayCheck', 'holidaycheck.com'],
	['Hostelworld', 'hostelworld.com'],
	['Hotels.com', 'hotels.com'],
	['OpenTable', 'opentable.com'],
	['Ostrovok', 'ostrovok.ru'],
	['Trip.com', 'trip.com'],
	['Tripadvisor', 'tripadvisor.com'],
	['Trustpilot', 'trustpilot.com'],
	['Uber Eats', 'ubereats.com'],
	['Yandex Maps', 'yandex.com'],
	['Yelp', 'yelp.com'],
].map(([name, value]) => ({ name, value }));

const site: INodeProperties = {
	displayName: 'Review Site',
	name: 'publisher',
	type: 'options',
	options: SITES,
	default: 'maps.google.com',
	description:
		'The site the page is on. For a site that is not listed, use an expression with its key, such as <code>example.com</code>.',
};

const clientReferenceId: INodeProperties = {
	displayName: 'Client Reference ID',
	name: 'client_reference_id',
	type: 'string',
	default: '',
	placeholder: 'e.g. hotel-042',
	description: 'Your own ID for the location',
};

const metadata: INodeProperties = {
	displayName: 'Metadata',
	name: 'metadata',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: 'Add Pair',
	default: {},
	description: "Your own key/value pairs. They come back with the location's reviews.",
	options: [
		{
			name: 'pair',
			displayName: 'Pair',
			values: [
				{ displayName: 'Key', name: 'key', type: 'string', default: '' },
				{ displayName: 'Value', name: 'value', type: 'string', default: '' },
			],
		},
	],
};

function location(
	show: Record<string, string[]>,
	extra: Partial<INodeProperties> = {},
): INodeProperties {
	return {
		displayName: 'Location',
		name: 'locationId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: { show },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchLocations', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. loc_0356KWz8Rk2Fh7Lq1Tn4Vb',
			},
		],
		...extra,
	};
}

function paging(show: Record<string, string[]>): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: { show },
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1 },
			default: 50,
			description: 'Max number of results to return',
			displayOptions: { show: { ...show, returnAll: [false] } },
		},
	];
}

function simplify(show: Record<string, string[]>): INodeProperties {
	return {
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: { show },
	};
}

const manyReviews = { resource: ['review'], operation: ['getAll'] };

export const reviewProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['review'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many reviews',
				description: 'Retrieve a list of reviews, newest first',
			},
		],
		default: 'getAll',
	},
	location(manyReviews, {
		required: false,
		description: 'Leave empty for the reviews of every location',
	}),
	...paging(manyReviews),
	simplify(manyReviews),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: manyReviews },
		options: [
			clientReferenceId,
			{
				displayName: 'Delivered After',
				name: 'since',
				type: 'dateTime',
				default: '',
				description: 'Only reviews ReviewLake stored at or after this time',
			},
			{
				displayName: 'Rating',
				name: 'rating',
				type: 'options',
				options: [1, 2, 3, 4, 5].map((n) => ({ name: `${n} Star${n > 1 ? 's' : ''}`, value: n })),
				default: 1,
				description: 'Only reviews with this rating, to the nearest star',
			},
			{ ...site, description: 'Only reviews from this site' },
			{
				displayName: 'Updated After',
				name: 'updated_since',
				type: 'dateTime',
				default: '',
				description:
					'Only reviews that were edited or got an owner reply at or after this time, oldest change first',
			},
		],
	},
];

const oneLocation = {
	resource: ['location'],
	operation: ['get', 'update', 'delete', 'refresh'],
};
const newLocation = { resource: ['location'], operation: ['create'] };
const manyLocations = { resource: ['location'], operation: ['getAll'] };

export const locationProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['location'] } },
		options: [
			{
				name: 'Check for New Reviews',
				value: 'refresh',
				action: 'Check location for new reviews',
				description: 'Check a location now. Each listing can be checked at most once an hour.',
			},
			{
				name: 'Create',
				value: 'create',
				action: 'Create location',
				description: 'Add a location to monitor. Its reviews load in the background.',
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete location',
				description: 'Stop monitoring a location and remove it',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get location',
				description: 'Retrieve a location with its listings',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many locations',
				description: 'Retrieve a list of locations, newest first (up to 500)',
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update location',
				description: 'Rename, pause or relabel a location',
			},
		],
		default: 'getAll',
	},
	location(oneLocation),
	{
		displayName: 'Listings',
		name: 'listings',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Listing',
		default: {},
		required: true,
		displayOptions: { show: newLocation },
		description:
			"The location's page on each review site, up to 20. A Google Maps link is enough on its own; for any other site, also add the name and address.",
		options: [
			{
				name: 'listing',
				displayName: 'Listing',
				values: [
					site,
					{
						displayName: 'Page URL',
						name: 'url',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://www.google.com/maps/place/…',
					},
				],
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: newLocation },
		options: [
			{
				displayName: 'Address',
				name: 'address',
				type: 'fixedCollection',
				default: {},
				placeholder: 'Add Address',
				options: [
					{
						name: 'value',
						displayName: 'Address',
						values: [
							{ displayName: 'City', name: 'city', type: 'string', default: '' },
							{
								displayName: 'Country Code',
								name: 'country',
								type: 'string',
								default: '',
								placeholder: 'e.g. IN',
								description: 'Two letters',
							},
							{ displayName: 'Postal Code', name: 'postal_code', type: 'string', default: '' },
							{ displayName: 'State', name: 'state', type: 'string', default: '' },
							{ displayName: 'Street', name: 'line1', type: 'string', default: '' },
						],
					},
				],
			},
			clientReferenceId,
			{
				displayName: 'History Months',
				name: 'history_months',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 600 },
				default: 12,
				description:
					'How far back to load reviews. Without this field you get the full history. History older than 12 months has a <a href="https://docs.reviewlake.io/guides/pricing">one-off price</a>.',
			},
			metadata,
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['location'], operation: ['update'] } },
		options: [
			clientReferenceId,
			metadata,
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{
				displayName: 'Paused',
				name: 'paused',
				type: 'boolean',
				default: true,
				description: 'Whether to stop checking the location for new reviews',
			},
		],
	},
	...paging(manyLocations),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: manyLocations },
		options: [clientReferenceId],
	},
];

const jobReviews = { resource: ['job'], operation: ['getReviews'] };

export const jobProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get job',
				description: 'Retrieve a job: a history load or a check for new reviews',
			},
			{
				name: 'Get Many Reviews',
				value: 'getReviews',
				action: 'Get many reviews of a job',
				description:
					'List all reviews a job found. Use it when a trigger event has more than 100 reviews.',
			},
		],
		default: 'getReviews',
	},
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. job_0356L2bT8wQe1Rk5Mz3Hn7',
		displayOptions: { show: { resource: ['job'] } },
	},
	{
		displayName: 'Reviews',
		name: 'change',
		type: 'options',
		options: [
			{ name: 'New', value: 'new' },
			{ name: 'New and Updated', value: 'all' },
			{ name: 'Updated', value: 'updated' },
		],
		default: 'new',
		description: 'Which of the reviews the job found',
		displayOptions: { show: jobReviews },
	},
	...paging(jobReviews),
	simplify(jobReviews),
];
