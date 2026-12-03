# Publishing and n8n availability

LeadMagic for n8n uses the npm package `n8n-nodes-leadmagic`. Existing workflows reference its node type `n8n-nodes-leadmagic.leadMagic`. The source repository is `LeadMagic/leadmagic-n8n`.

## One-time npm setup

An npm package owner must sign in and configure a GitHub Actions trusted publisher in the package Settings/Access page:

| Field | Value |
| --- | --- |
| GitHub organization | `LeadMagic` |
| Repository | `leadmagic-n8n` |
| Workflow filename | `publish.yml` |
| Environment | `npm-release` |
| Allowed action | Direct `npm publish` |

Regular releases authenticate through npm trusted publishing. Confirm that the package’s trusted publisher matches the settings above before releasing. GitHub issues a short-lived OIDC token for each run. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).

## Recover a fully unpublished package

When all versions are unpublished, npm removes the package settings, including its trusted publisher. Confirm the registry has no published versions and use a version that has never been published. npm holds the package name for 24 hours after a full unpublish.

1. Create a temporary [granular npm access token](https://docs.npmjs.com/creating-and-viewing-access-tokens/) with **Read and write (publish and stage)** under packages, **All Packages**, **Bypass two-factor authentication**, and the shortest expiry. A package that does not yet exist cannot be selected individually. Save the token as the `NPM_TOKEN` secret in the GitHub `npm-release` environment. npm plans to [end direct publishing with granular tokens in January 2027](https://docs.npmjs.com/about-access-tokens/#direct-publishing-is-being-deprecated).
2. After the recovery workflow is on `main`, run **Publish to npm** on `main` with `bootstrap=true` and `dry_run=false`, then approve the deployment. The workflow validates and publishes with provenance. An older failed run still uses its original workflow definition.
3. Verify the version and provenance on npm. Delete the GitHub secret and revoke the temporary npm token.
4. Configure the trusted publisher above when the next version is ready. npm requires a successful trusted publish within two days of creating the configuration. Verify the next release completes using OIDC.

## Validate and publish

1. Update the package version and changelog; install with the committed pnpm lockfile.
2. Run `pnpm lint`, `pnpm test`, `pnpm check:package`, the dependency audit, and the public-file check. Test an installed package in a development n8n instance before release. Use synthetic inputs and obtain authorization before any paid API call.
3. Merge after CI passes. The `npm-release` environment requires approval from `@jesseoue` before a release or dry run starts. Run the **Publish to npm** workflow on `main` with `dry_run=true` to inspect packaging.
4. Publish a GitHub release with a tag matching the package version (`v` followed by the version in `package.json`), or manually run the workflow on `main` with `dry_run=false`. Both publish using provenance and must reference a commit already in `main`. Do not reuse an npm version that already exists.
5. Verify the npm version, integrity, provenance, logo assets, and node/credential entrypoints. Install the published version in a development n8n instance and test saved workflow compatibility.

## n8n verification

### Updates to LeadMagic

For an update to the verified LeadMagic node, publish a new version under `n8n-nodes-leadmagic`. n8n monitors this package on npm automatically, checks the update against its guidelines, and rolls out approved updates on its biweekly release cycle. Check the live version in the Creator Portal and the public listing before announcing availability in n8n. [LeadMagic in the Creator Portal](https://creators.n8n.io/nodes/n8n-nodes-leadmagic/integration) · [Public LeadMagic listing](https://n8n.io/integrations/leadmagic/)

### First verification of a new community node

Submit a newly published community node through the Creator Portal for its initial review. Provide the npm package, GitHub repository, README and authentication instructions, supported operations, example workflows with synthetic data, and test evidence. Supply any requested test credentials privately through n8n's authorized process. [Verification guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines) · [Submission instructions](https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes)

### Branding assets

The official SVG has an opaque purple background, so the same artwork is used for the light and dark icon variants. Strict lint passes with no warnings and no disabled rules.

When refreshing branding, copy the official icon into `nodes/LeadMagic/leadmagic.svg`, `nodes/LeadMagic/leadmagic.dark.svg`, `credentials/leadmagic.svg`, and `credentials/leadmagic.dark.svg`. Keep the artwork and square viewBox intact. Preview it at 16, 24, 32, and 48 pixels on both light and dark backgrounds. `pnpm check:package` verifies that both source copies and both packaged copies match, and rejects SVG assets with external references or active content.
