
## Review before publishing

Check the details below, click **Review deployments**, select <code>desktop-test</code> and click **Approve and deploy**. If anything is incorrect, click **Reject**.

| Item | Release details |
| --- | --- |
| Environment | <code>test</code> |
| Version | <code>1.0.0</code> |
| Packaged channel | <code>nightly</code> |
| Target channels | <code>nightly</code> |
| Rollout percentage | Full rollout (unset) |
| Platform | <code>mac-arm64</code> |
| Test release ID | <code>aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa</code><br>A random prefix makes test download URLs harder to guess. Use the same prefix throughout a sequence of upgrade tests. |
| Download URL preview | <a href="https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.dmg">https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.dmg</a><br>These download URLs may be unavailable until approval. |
| Update YAML | <a href="https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/feeds/mac-arm64/nightly-mac.yml">https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/feeds/mac-arm64/nightly-mac.yml</a><br>This release updates the file. Until approval it may be missing or point to an older version. |
| Package source | <a href="https&#58;//github.com/owner/repo/actions/runs/10/attempts/2">View packaging run #10 · attempt 2</a><br>Source <code>master @ bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb</code><br>Runner <code>fixture-runner</code> |
| Signing and notarization | DMG verified<br>Application in ZIP verified |
| Git tag | No tag (test environment) |

### Steps after approval

1. Recheck the artifacts and release targets. Stop if they differ from the approval summary.
2. Lock each selected channel independently. Upload missing files, skip identical files and stop on conflicts.
3. Update the YAML above and save a separate release record for each channel.

**This release only affects test. Production stays unchanged.**

<details>
<summary>Technical details and file list</summary>

COS bucket <code>fixture-1250000000</code>

The release ID comes from the package manifest. Packaging uses the `test_release_id` form value or, when blank, `DOWNLOAD_TEST_RELEASE_ID` from the runner’s `presets/test.env`. Publishing keeps that ID.

Approval summary SHA-256 <code>cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc</code>

Total files 4. Sizes and SHA-256 hashes reflect the uploaded bytes, including the updated YAML.

| File | Size | SHA-256 |
| --- | --- | --- |
| <a href="https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.dmg">orbit-harness-1.0.0-mac-arm64.dmg</a> | 11 bytes | <code>eac5da462cb16554774d722fa4093739ffc9ade2f4c6e8ee54041e71908f1408</code> |
| <a href="https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.zip">orbit-harness-1.0.0-mac-arm64.zip</a> | 23 bytes | <code>7039e7b3e00d39fbfb2948ba31b6216ac9ffff01b4117a1cec08025255d9ad10</code> |
| <a href="https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bin/mac-arm64/orbit-harness-1.0.0-mac-arm64.zip.blockmap">orbit-harness-1.0.0-mac-arm64.zip.blockmap</a> | 16 bytes | <code>4fd6c7d73e713d7f54f173dfc845d046d267f9e62c80a92670b0696131bfb74a</code> |
| <a href="https&#58;//example.com/orbit-desk/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/feeds/mac-arm64/nightly-mac.yml">nightly-mac.yml</a> | 275 bytes | <code>6b7f421e67a8358256f9b84d1533b50140dcb5af4ec2c47865c438a4d15969ac</code> |

</details>

In a public repository the download URLs and test release ID in this summary are public. A random prefix cannot replace authentication.
