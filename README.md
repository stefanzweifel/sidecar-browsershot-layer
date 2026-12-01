# sidecar-browsershot-layer

An AWS Lambda Layer containing `puppeteer-core`; mainly used by [sidecar-browsershot](https://github.com/stefanzweifel/sidecar-browsershot), but feel free to use it in your projects as well.

The latest version of `sidecar-browsershot-layer` contains the following dependencies and their versions:

- `puppeteer-core`: v25.19.0

This layer works great in combination with [shelfio/chrome-aws-lambda-layer](https://github.com/shelfio/chrome-aws-lambda-layer) to run Chromium on AWS Lambda.

## Available Regions

We've deployed this layer to a number of AWS regions. Use the ARN that matches your region from the list below.

- `arn:aws:lambda:us-east-1:821527532446:layer:sidecar-browsershot-layer:9`
- `arn:aws:lambda:us-east-2:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:us-west-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:us-west-2:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:ca-central-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:eu-central-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:eu-west-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:eu-west-2:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:eu-west-3:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:eu-north-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:ap-northeast-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:ap-northeast-2:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:ap-southeast-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:ap-southeast-2:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:ap-south-1:821527532446:layer:sidecar-browsershot-layer:8`
- `arn:aws:lambda:sa-east-1:821527532446:layer:sidecar-browsershot-layer:8`

## Development

This repository holds bash scripts to help with the development and deployment of this layer. Most scripts require the [aws CLI](https://aws.amazon.com/cli/) to be installed and [jq](https://stedolan.github.io/jq/) for JSON parsing.

### Common Script Arguments

Most scripts in `bin/` accept the following arguments:

- `--stage <test|prod>`: Target namespace (default: `prod`). Affects layer and bucket names.
- `--profile <name>`: AWS CLI profile to use.
- `--regions "<list>"`: Space-separated list of regions.
- `--canary-region <region>`: Region used for canary testing (default: `us-east-1`).

### Creating new layer zip file

An AWS Layer is a ZIP file containing code. This layer contains a `node_modules` folder with `puppeteer-core`.

```shell
npm install
npm run build
```

### Local Smoke Test

Verify the generated ZIP structure and that `puppeteer-core` can be required.

```shell
npm run smoke:test
```

### Local Canary Test

Run the canary handler in the official AWS Lambda Node 24 container image. The handler loads `puppeteer-core` from the layer, launches Chromium from [`@sparticuz/chromium`](https://github.com/Sparticuz/chromium) (the package inside the chrome-aws-lambda layer) and renders a page to PNG and PDF. Requires Docker.

```shell
npm run build
npm run canary:local
```

The Chromium version is set by `CHROMIUM_VERSION` in `bin/config.sh`. Keep it in line with the chrome-aws-lambda layer that sidecar-browsershot uses. Override it to test another version:

```shell
CHROMIUM_VERSION=158.0.0 npm run canary:local
```

### AWS Canary Test

Deploy the layer to the `test` namespace in the canary region, then create and invoke a small Lambda function with this layer and the chrome-aws-lambda layer (`CHROMIUM_LAYER_VERSION` in `bin/config.sh`). The function renders a page to PNG and PDF.

```shell
# Deploy canary (publishes test layer and updates canary Lambda)
bin/canary-deploy.sh --stage test --profile your-profile

# Invoke canary and check results
bin/canary-invoke.sh --stage test --profile your-profile
```

### Publish new layer version

Publish the layer to all supported regions.

```shell
# Deploy to test namespace (private by default)
bin/publish-layer.sh --stage test --profile your-profile

# Deploy to prod namespace (public by default)
bin/publish-layer.sh --stage prod --profile your-profile
```

### Create Buckets for supported regions

Create AWS S3 buckets in the supported regions if they don't exist.

```shell
bin/create-buckets.sh --stage prod --profile your-profile
```

### Get Latest Layer ARNs

Fetch the latest layer ARNs for all supported regions. Useful for updating documentation or downstream packages.

```shell
bin/get-layer-arns.sh --stage prod --profile your-profile
```

### Update README with Latest ARNs

Automatically update the "Available Regions" section in the README with the latest layer ARNs. This is run automatically by CI after a production deployment.

```shell
bin/update-readme-arns.sh --stage prod --profile your-profile
```

## CI/CD Workflow

This project uses GitHub Actions for automation.

### CI (Pull Requests / Push to main)

- Builds the layer ZIP.
- Runs the local smoke test.
- Runs the local canary test (renders a page with Chromium in the Lambda container image).

Dependabot opens update PRs monthly. The `dependabot-merge` job in `ci.yml` merges minor and patch updates after `build-test` passes. Major updates need a manual review.

### Monthly Release

`monthly-release.yml` runs on the 3rd of each month. If the `puppeteer-core` version on `main` has no tag yet, it creates a GitHub release and tag (`v<puppeteer-version>-<date>`), which starts the release workflow. Run it by hand with `force` to release the same `puppeteer-core` version again.

### Release (Tags `v*`)

1. **Build**: Creates the production artifact.
2. **Test Canary**: Deploys the artifact to the `test` namespace in `us-east-1` and runs the canary invoke test.
3. **Production Deployment**: After manual approval in GitHub Environments (`production`), publishes the layer to all supported regions under the `prod` namespace.
4. **Update README**: Commits the new ARNs to `main`.
5. **Publish Release**: Attaches `layer-arns.json` (region → ARN and version) to the GitHub release and sends a `layer-released` event to sidecar-browsershot. Its `update-layer-versions` workflow opens a pull request that updates `resources/layers.json`.

#### Setup Requirements

- **AWS OIDC**: GitHub Actions should be configured to authenticate via OIDC.
- **Secrets**:
  - `AWS_ROLE_ARN`: The ARN of the IAM role for GitHub Actions to assume.
  - `RELEASE_APP_PRIVATE_KEY`: The private key of the GitHub App that creates the monthly release and notifies sidecar-browsershot.
- **Variables**:
  - `RELEASE_CLIENT_ID`: The Client ID of that GitHub App. The App needs Contents and Pull requests write access and must be installed on this repository and on sidecar-browsershot.
- **IAM Permissions**: The role needs permissions for S3 (PutObject), Lambda (PublishLayerVersion, AddLayerVersionPermission, Create/Update/Invoke Function, GetLayerVersion on the chrome-aws-lambda layer), and IAM (GetRole).
- **Canary Role**: A role named `sidecar-browsershot-layer-canary-role` must exist for the canary Lambda function to use.

## Changelog

Please see [CHANGELOG](CHANGELOG.md) for more information on what has changed recently.

## Contributing

Please see [CONTRIBUTING](.github/CONTRIBUTING.md) for details.

## Security Vulnerabilities

Please review [our security policy](../../security/policy) on how to report security vulnerabilities.

## Credits

- [Stefan Zweifel](https://github.com/stefanzweifel)
- [All Contributors](../../contributors)

## License

The MIT License (MIT). Please see [License File](LICENSE.md) for more information.
