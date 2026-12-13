
## Review before publishing

Check the details below, click **Review deployments**, select <code>desktop-production</code> and click **Approve and deploy**. If anything is incorrect, click **Reject**.

| Item | Release details |
| --- | --- |
| Environment | <code>production</code> |
| Version | <code>1.0.0</code> |
| Packaged channel | <code>stable</code> |
| Target channels | <code>stable</code>, <code>develop</code>, <code>nightly</code> |
| Rollout percentage (stable) | 20% |
| Rollout percentage (develop) | 20% |
| Rollout percentage (nightly) | 20% |
| Platform | <code>mac-arm64</code> |
| Download URL preview | <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/stable/orbit-harness-1.0.0-mac-arm64.dmg">https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/stable/orbit-harness-1.0.0-mac-arm64.dmg</a><br><a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/develop/orbit-harness-1.0.0-mac-arm64.dmg">https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/develop/orbit-harness-1.0.0-mac-arm64.dmg</a><br><a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.dmg">https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.dmg</a><br>These download URLs may be unavailable until approval. |
| Update YAML | <a href="https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/stable-mac.yml">https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/stable-mac.yml</a><br><a href="https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/develop-mac.yml">https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/develop-mac.yml</a><br><a href="https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/nightly-mac.yml">https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/nightly-mac.yml</a><br>This release updates the file. Until approval it may be missing or point to an older version. |
| Package source | <a href="https&#58;//github.com/owner/repo/actions/runs/11/attempts/1">View packaging run #11 · attempt 1</a><br>Source <code>master @ bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb</code><br>Runner <code>fixture-runner</code> |
| Signing and notarization | DMG verified<br>Application in ZIP verified |
| Fixed website installer | <a href="https&#58;//unconfigured.invalid/desktop/orbit-latest-macos-arm64.dmg">https&#58;//unconfigured.invalid/desktop/orbit-latest-macos-arm64.dmg</a><br>Replace the installer with version <code>1.0.0</code>. There is no downgrade protection. A later job uploads the installer and refreshes the website cache and may require separate approval. |
| Git tag | <code>desktop-v1.0.0</code> |

### Steps after approval

1. Recheck the artifacts and release targets. Stop if they differ from the approval summary.
2. Lock each selected channel independently. Upload missing files, skip identical files and stop on conflicts.
3. Update the YAML above and save a separate release record for each channel.
4. Tag the packaged commit. If tagging fails, record the release as published with a pending tag.

<details>
<summary>Technical details and file list</summary>

COS bucket <code>prod-1250000000</code>

Approval summary SHA-256 <code>cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc</code>

Total files 12. Sizes and SHA-256 hashes reflect the uploaded bytes, including the updated YAML.

| File | Size | SHA-256 |
| --- | --- | --- |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/stable/orbit-harness-1.0.0-mac-arm64.dmg">orbit-harness-1.0.0-mac-arm64.dmg</a> | 11 bytes | <code>eac5da462cb16554774d722fa4093739ffc9ade2f4c6e8ee54041e71908f1408</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/stable/orbit-harness-1.0.0-mac-arm64.zip">orbit-harness-1.0.0-mac-arm64.zip</a> | 17 bytes | <code>2a0b19afdfe6ba2d01a822bf194bf3a6e59fb0cf1dd907141a6f081a735bfd88</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/stable/orbit-harness-1.0.0-mac-arm64.zip.blockmap">orbit-harness-1.0.0-mac-arm64.zip.blockmap</a> | 16 bytes | <code>4fd6c7d73e713d7f54f173dfc845d046d267f9e62c80a92670b0696131bfb74a</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/stable-mac.yml">stable-mac.yml</a> | 280 bytes | <code>d276c84c41b412a0d6379ee3d5f3a900667289059bc4ece5d0700337b0ee6d17</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/develop/orbit-harness-1.0.0-mac-arm64.dmg">orbit-harness-1.0.0-mac-arm64.dmg</a> | 11 bytes | <code>eac5da462cb16554774d722fa4093739ffc9ade2f4c6e8ee54041e71908f1408</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/develop/orbit-harness-1.0.0-mac-arm64.zip">orbit-harness-1.0.0-mac-arm64.zip</a> | 17 bytes | <code>2a0b19afdfe6ba2d01a822bf194bf3a6e59fb0cf1dd907141a6f081a735bfd88</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/develop/orbit-harness-1.0.0-mac-arm64.zip.blockmap">orbit-harness-1.0.0-mac-arm64.zip.blockmap</a> | 16 bytes | <code>4fd6c7d73e713d7f54f173dfc845d046d267f9e62c80a92670b0696131bfb74a</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/develop-mac.yml">develop-mac.yml</a> | 281 bytes | <code>d1b1ba7b45a2add1fb987ab0b71afa92da77716f2dba1e01c9bef48672e820ff</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.dmg">orbit-harness-1.0.0-mac-arm64.dmg</a> | 11 bytes | <code>eac5da462cb16554774d722fa4093739ffc9ade2f4c6e8ee54041e71908f1408</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.zip">orbit-harness-1.0.0-mac-arm64.zip</a> | 17 bytes | <code>2a0b19afdfe6ba2d01a822bf194bf3a6e59fb0cf1dd907141a6f081a735bfd88</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.zip.blockmap">orbit-harness-1.0.0-mac-arm64.zip.blockmap</a> | 16 bytes | <code>4fd6c7d73e713d7f54f173dfc845d046d267f9e62c80a92670b0696131bfb74a</code> |
| <a href="https&#58;//unconfigured.invalid/orbit-desk/feeds/mac-arm64/nightly-mac.yml">nightly-mac.yml</a> | 273 bytes | <code>1aa974f53b2646d9c7a8e4aba8f86280fee3f1ac4dc5f25653b3c0e38f091598</code> |

</details>

In a public repository the download URLs and test release ID in this summary are public. A random prefix cannot replace authentication.
