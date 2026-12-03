// ParkPermit on Azure: one App Service (Linux, Node 22) serves the API and the React build from
// the same origin. GitHub Actions deploys from main only, via OIDC to a managed identity whose
// federated credentials trust this repository's "production" environment and nothing else.
// Deployed once by scripts/azure-setup.sh; code deploys by .github/workflows/deploy.yml.
targetScope = 'resourceGroup'

@description('Azure region for all resources.')
param location string = resourceGroup().location

param appName string = 'parkpermit'
param environmentName string = 'production'

@description('App Service plan size. B1 is the smallest with Always On; F1 is free but sleeps.')
@allowed(['F1', 'B1', 'B2', 'S1', 'P0v3'])
param skuName string = 'B1'

param githubOwner string = 'shivaavishnus'
param githubRepo string = 'parkpermit'
@description('Numeric GitHub owner and repo IDs, for repositories that use immutable OIDC subjects.')
param githubOwnerId string = '197048504'
param githubRepoId string = '1472937482'

@secure()
@description('MongoDB connection string (Atlas).')
param mongodbUri string

@secure()
@description('Secret for signing session tokens.')
param jwtSecret string

var tags = { app: appName, env: environmentName }
var siteName = '${appName}-${environmentName}-${uniqueString(resourceGroup().id)}'
var websiteContributor = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  'de139f84-1756-47ae-9be6-808fbbe84772'
)

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${appName}-${environmentName}-plan'
  location: location
  tags: tags
  kind: 'linux'
  sku: { name: skuName }
  properties: { reserved: true }
}

resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: siteName
  location: location
  tags: tags
  kind: 'app,linux'
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    siteConfig: {
      linuxFxVersion: 'NODE|22-lts'
      appCommandLine: 'node server.mjs'
      alwaysOn: skuName != 'F1'
      healthCheckPath: '/api/health'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      http20Enabled: true
      appSettings: [
        { name: 'NODE_ENV', value: 'production' }
        { name: 'MONGODB_URI', value: mongodbUri }
        { name: 'JWT_SECRET', value: jwtSecret }
        { name: 'CLIENT_DIR', value: '/home/site/wwwroot/public' }
        { name: 'CLIENT_ORIGIN', value: '' }
        { name: 'TRUST_PROXY', value: '1' }
        { name: 'NODE_OPTIONS', value: '--enable-source-maps' }
        { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
        { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '1' }
      ]
    }
  }
}

// No username/password publishing: deploys authenticate with Microsoft Entra tokens only.
resource scmBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2023-12-01' = {
  parent: site
  name: 'scm'
  properties: { allow: false }
}

resource ftpBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2023-12-01' = {
  parent: site
  name: 'ftp'
  properties: { allow: false }
}

resource deployIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${appName}-${environmentName}-github-deploy'
  location: location
  tags: tags
}

// Federated credentials must be created one at a time, hence the dependsOn chain.
resource fedClassic 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployIdentity
  name: 'github-${environmentName}'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${githubOwner}/${githubRepo}:environment:${environmentName}'
    audiences: ['api://AzureADTokenExchange']
  }
}

resource fedImmutable 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployIdentity
  name: 'github-${environmentName}-immutable'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${githubOwner}@${githubOwnerId}/${githubRepo}@${githubRepoId}:environment:${environmentName}'
    audiences: ['api://AzureADTokenExchange']
  }
  dependsOn: [fedClassic]
}

// Least privilege: the deploy identity can manage this web app only.
resource deployRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(site.id, deployIdentity.id, websiteContributor)
  scope: site
  properties: {
    roleDefinitionId: websiteContributor
    principalId: deployIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output webAppName string = site.name
output siteUrl string = 'https://${site.properties.defaultHostName}'
output deployClientId string = deployIdentity.properties.clientId
output tenantId string = subscription().tenantId
output subscriptionId string = subscription().subscriptionId
