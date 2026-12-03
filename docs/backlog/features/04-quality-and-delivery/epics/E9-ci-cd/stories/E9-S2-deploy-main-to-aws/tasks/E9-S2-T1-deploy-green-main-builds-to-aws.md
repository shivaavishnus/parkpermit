# E9-S2-T1 · Deploy green main builds to AWS

[E9-S2 · Deploy main to AWS](../README.md)

After CI passes on `main`, upload the Lambda bundle, deploy `infra/app.yml` with CloudFormation, and publish the client build to S3 behind CloudFront.
