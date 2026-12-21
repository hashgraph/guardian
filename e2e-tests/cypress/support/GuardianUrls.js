const BASE_URL = Cypress.config('baseUrl');
const PORT = Cypress.expose('portWeb') || 4200;

function withoutTrailingSlash(url) {
	if (!url) {return url;}
	return url.endsWith('/') ? url.slice(0, -1) : url;
}

const URL = {
	// Web
	Root: BASE_URL ? withoutTrailingSlash(BASE_URL) : 'http://localhost:' + PORT + '',

	//Tabs
	Policies: '/policy-viewer',
	Tools: '/tools',
	Tokens: '/tokens',
	Contracts: '/contracts',
	Modules: '/modules',
	Profile: '/user-profile',
	UserTokens: '/user-profile?tab=tokens',
	Schemas: '/schemas',
	Artifacts: '/artifacts',
	Status: '/admin/status',
	Settings: '/admin/settings',
	Logs: '/admin/logs',
	ExternalConnections: '/external-connections',
	UserManagement: '/user-management',
	TokensUser: '/tokens-user',
};

export default URL;
