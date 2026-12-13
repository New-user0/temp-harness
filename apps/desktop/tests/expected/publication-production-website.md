
## Review before publishing

Check the details below, click **Review deployments**, select <code>desktop-production</code> and click **Approve and deploy**. If anything is incorrect, click **Reject**.

| Item | Release details |
| --- | --- |
| Environment | <code>production</code> |
| Version | <code>1.0.0</code> |
| Packaged channel | <code>stable</code> |
| Target channels | <code>stable</code> |
| Rollout percentage | Full rollout (unset) |
| Platform | <code>win-x64</code> |
| Download URL preview | <a href="https&#58;//download.example.com/orbit-desk/bin/win-x64/stable/orbit-harness-1.0.0-win-x64.exe">https&#58;//download.example.com/orbit-desk/bin/win-x64/stable/orbit-harness-1.0.0-win-x64.exe</a><br>These download URLs may be unavailable until approval. |
| Update YAML | <a href="https&#58;//download.example.com/orbit-desk/feeds/win-x64/stable.yml">https&#58;//download.example.com/orbit-desk/feeds/win-x64/stable.yml</a><br>This release updates the file. Until approval it may be missing or point to an older version. |
| Package source | <a href="https&#58;//github.com/owner/repo/actions/runs/20/attempts/3">View packaging run #20 · attempt 3</a><br>Source <code>orbit-v1.0.0 @ aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa</code><br>Runner <code>windows-publisher</code> |
| Signing and notarization | EXE signature verified |
| Fixed website installer | <a href="https&#58;//unconfigured.invalid/desktop/orbit-latest-windows-x64.exe">https&#58;//unconfigured.invalid/desktop/orbit-latest-windows-x64.exe</a><br>Replace the installer with version <code>1.0.0</code>. There is no downgrade protection. A later job uploads the installer and refreshes the website cache and may require separate approval. |
| Git tag | <code>desktop-v1.0.0</code> |

### Steps after approval

1. Recheck the artifacts and release targets. Stop if they differ from the approval summary.
2. Lock each selected channel independently. Upload missing files, skip identical files and stop on conflicts.
3. Update the YAML above and save a separate release record for each channel.
4. Tag the packaged commit. If tagging fails, record the release as published with a pending tag.

<details>
<summary>Technical details and file list</summary>

COS bucket <code>production-1234567890</code>

Approval summary SHA-256 <code>cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc</code>

Total files 2. Sizes and SHA-256 hashes reflect the uploaded bytes, including the updated YAML.

| File | Size | SHA-256 |
| --- | --- | --- |
| <a href="https&#58;//download.example.com/orbit-desk/bin/win-x64/stable/orbit-harness-1.0.0-win-x64.exe">orbit-harness-1.0.0-win-x64.exe</a> | 15 bytes | <code>e34210a6de4f653edf588301431c3d69a633638cbf587345cc50a7fed9f38f4c</code> |
| <a href="https&#58;//download.example.com/orbit-desk/feeds/win-x64/stable.yml">stable.yml</a> | 15 bytes | <code>8850e6075dda0080c526269a4de29848c32c2a65e3d81f4a64ed8ce53d4b47c1</code> |

</details>

In a public repository the download URLs and test release ID in this summary are public. A random prefix cannot replace authentication.
