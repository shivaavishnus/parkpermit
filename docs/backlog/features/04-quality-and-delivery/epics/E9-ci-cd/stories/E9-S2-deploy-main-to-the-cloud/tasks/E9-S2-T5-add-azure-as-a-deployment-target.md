# E9-S2-T5 · Add Azure as a deployment target

[E9-S2 · Deploy main to the cloud](../README.md)

Deploy `main` to one Azure App Service (Node 22) serving the API and the React build from one origin, provisioned with Bicep, reached through GitHub OIDC and a managed identity, and selected with `DEPLOY_TARGET=azure`; smoke-test the bundle in CI and the live site after each deploy.
