import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ReviewLakeApi implements ICredentialType {
	name = 'reviewLakeApi';

	displayName = 'ReviewLake API';

	icon: Icon = { light: 'file:../icons/reviewlake.svg', dark: 'file:../icons/reviewlake.dark.svg' };

	documentationUrl = 'https://docs.reviewlake.io/api-reference/authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'rl_live_…',
			description: 'Create one on the API keys page of your ReviewLake dashboard',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.reviewlake.io/v1',
			url: '/me',
		},
	};
}
