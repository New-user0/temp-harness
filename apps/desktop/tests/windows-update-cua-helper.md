# Verify the Computer Use helper during Windows Desktop updates

Start each update from the same installation of version A. Compare an idle system with one running a Computer Use (CUA) request. Record whether the installer succeeded, whether the restarted Desktop and installed helper both belong to B, and which process served the first request after restart.

| A → B scenario | Status | Installer exit | Restarted Desktop and installed helper | First request service path and SHA-256 |
| --- | --- | --- | --- | --- |
| Helper never started (enable CUA after B starts) | Not run | — | — | — |
| CUA enabled and helper started automatically, no manual calls | Not run | — | — | — |
| CUA request in progress | Not run | — | — | — |

Use a version A that gives Host a handle to the Windows Job for the shared service. Windows then ends the service when Host exits. A version without this behavior can leave the service idle for 600000 ms by default, blocking the installer from backing up the directory. Use that version only for the [failure control](#old-helper-control).

## Implementation and evidence

| Stage | Behavior to observe |
| --- | --- |
| Account row | The [button](../../../packages/client/ui-settings-general/src/client/DesktopUpdateIndicator.tsx) calls `updates.open()` through the [update source](../../../packages/client/ui-settings-general/src/client/desktop-update-source.ts) and [preload](../src/preload-app.ts). The `updatesOpen` IPC invokes `openUpdatePrompt()` in the [main process](../src/main.ts). Record both the download click and the later restart confirmation. |
| Handoff | Host checks active tasks before confirmation, then locks and checks again. [Host shutdown](../src/host-process.ts) must finish within 10 seconds, exit with code 0, and report `shutdown-complete`. The [coordinator](../src/update-coordinator.ts) requests silent installation and restart with `quitAndInstall(true, true)`. |
| Replacement | [NSIS](../scripts/installer.nsh) checks the Desktop executable by full path. For an update in place, it extracts B into `<install-root>.new-*` on the same volume, moves A into `.old-*`, then promotes B. [Directory replacement](../scripts/installer-directories.nsh) retries Windows errors 5, 32 and 33 a limited number of times and tries to restore A if promotion fails. The installer neither checks nor terminates helper processes. |
| Identity | Host resolves the [bundled x64 executable](../scripts/verify-windows-cua-helper.ts) using the [ASAR unpack rules](../scripts/windows-asar-unpack.mjs) and [native path resolver](../../../packages/experimental/cua-windows/src/native-build.ts). It passes the executable SHA-256 as `--runtime-key` to the `--serve` connector, plus its own `--host-pid` on Windows. The connector opens or creates a named kill-on-close Job and duplicates a handle into Host. It reuses a `--shared-server` or starts one with explicit breakaway from the connector child Job. The service joins the named Job. The Job and pipe are specific to the user, Windows session and digest. The [connector](../../../packages/experimental/cua-windows/native/entry/SharedRuntime.cs) verifies the server PID and image digest. |
| Shutdown | [Connector cleanup](../../../packages/experimental/cua-windows/src/native-runtime.ts) releases the Agent connection, closes stdin and, if necessary, terminates and waits for the connector. The [shared service](../../../packages/experimental/cua-windows/native/entry/NativeServer.cs) belongs to the [named Job](../../../packages/experimental/cua-windows/native/entry/SharedJob.cs). When Host exits or is terminated, Windows closes its handle. Closing the final handle ends the service and releases the executable, even if native cleanup stalls. With Host running and no active connections, the service uses [`connectTimeoutMs`](../../../packages/experimental/cua-windows/src/index.ts), which defaults to 600000 ms. Track all three processes separately. |

## Prepare a restorable installation

1. Use an unlocked Windows x64 VM with a snapshot, a dedicated account or an approved test machine. Before reusing an account, quit Desktop and back up the installation, HKCU installation and protocol registrations, shortcuts, Electron userData, `ORBIT_HARNESS_HOME` and update cache. Record the Windows build, session ID, paths and channel. Restore and verify the original version after testing. See [installed upgrades](README.md#verification-installed).
2. Use complete, signed x64 NSIS installers with the same app identity, test publisher and channel, with B newer than A. From separate clean installs, record the Desktop versions, build IDs, installer SHA-256 values and installed helper SHA-256 values HA and HB. Require HA and HB to differ. If needed, change the helper assembly version in B before signing, then [package](../packaging/README.md) and [sign](../windows-signing/README.md) normally. Hash the shipped binaries.
3. Serve A and then B from a guest-private feed, such as a local server on `127.0.0.1`. Verify the channel metadata, installer size, SHA-512 and publisher. Keep HTTP logs. Record any changes to A’s `resources\app-update.yml` before the first check. Use the ordinary update process in both runs.
4. Enable bundled Computer Use in A and leave `helperPath` unset. Open a standard-privilege Notepad window with a unique marker. Save a recognizable Session and a setting. Shut down the VM and save its snapshot, or quit, save the data and cache, and reinstall A before each run. If the helper starts automatically, record that idle case separately and disable CUA in A for the zero-process control.

## Start capture before launching A

Use a separate evidence directory outside the installation for each run. Capture process and filesystem events in Process Monitor with a disk backing file. Keep the full PML before filtering by PID, path or time. A Desktop-only process tree omits shared services started with breakaway. Record the capture time zone and correlate events in UTC.

In PowerShell, set `$desktopExe` to the registered executable path and `$caseDir` to the absolute evidence directory. Confirm the initial hash is HA and launch A from that shell to enable the [update journal](../src/update-journal.ts).

```powershell
$installRoot = Split-Path -Parent $desktopExe
$relativeHelper = 'resources\app.asar.unpacked\orbit\node_modules\@orbit\orbit-cua-windows\native\bin\win-x64\orbit-cua-windows.exe'
$diskHelper = Join-Path $installRoot $relativeHelper
$env:ORBIT_HARNESS_DESKTOP_UPDATE_JOURNAL_DIR = Join-Path $caseDir 'journal'
Get-FileHash -Algorithm SHA256 -LiteralPath $diskHelper
Start-Process -FilePath $desktopExe
```

Capture the following snapshot immediately before the download click and final confirmation, after B starts, and during the first CUA request. Keep continuous process creation events. On first sight of each PID, record its creation time, path, runtime key and file hash, including any access errors. After promotion the same path can point to a different binary, so a later disk hash cannot identify an earlier PID.

```powershell
$observed = [DateTime]::UtcNow.ToString('o')
$helpers = @(Get-CimInstance Win32_Process -Filter "Name='orbit-cua-windows.exe'" -ErrorAction Stop)
[pscustomobject]@{ UTC = $observed; Count = $helpers.Count }
foreach ($helper in $helpers) {
    $helper | Select-Object ProcessId, ParentProcessId, CreationDate, SessionId, ExecutablePath, CommandLine
    if ($helper.ExecutablePath) {
        Get-FileHash -Algorithm SHA256 -LiteralPath $helper.ExecutablePath
    }
}
```

## Run the update from the account row

| Stage | Idle control | Active request |
| --- | --- | --- |
| Workspace ready | Confirm A and HA. Avoid CUA calls and pages that probe the helper. | Confirm A and HA. Authorize Computer Use in Desktop, read the Notepad marker and run a bounded `cua_run_code` loop calling `await win.getAccessibilityTree()` on the selected window. Retain the tool log. |
| Update available | Offer the same B to both runs. In the zero-process control, confirm neither helper role exists. Record the click in UTC. | Click the update during a read. Immediately beforehand record the PID, path, key and hash of both `--serve` and `--shared-server` in A. |
| Installation ready | Confirm the absence of helper processes again. Choose Install and restart. Check the continuous trace for brief starts between snapshots. | Recheck the two roles and the active tool call. Choose Stop tasks and update. Use Session timing and named pipe activity to confirm actual work at both clicks. Repeat from the snapshot if reads finished early or were awaiting authorization. |
| Handoff | Observe NSIS exit, automatic restart and the first CUA request. | Record when the last read finished or stopped and when Host, connector and service exited. Compare each time with directory backup, promotion and B startup. Leave the processes and installer alone. |

Save both per-PID JSONL journals with `download-requested`, target version, state changes, `install-confirmed`, `quit-requested`, `started.version` and `workspace-ready` or failure events. If Explorer launches B, set the user-level journal directory for the test account and broadcast the environment change. Restore it afterward. Keep feed requests, UI timestamps and errors.

Use Process Create and Process Exit events to correlate PIDs, paths, command lines, timestamps and exit status for Desktop, Host, both helper roles, NSIS and its workers. An independent observer can instead hold the installer handle from the update cache and read its exit code. Record “not started” for a preparation failure with no creation event and “unknown” for a missing capture.

Collect `directory-failure-*.log` and `extract-failure-*.log` under `%LOCALAPPDATA%\<updater-cache>\installer-logs\` and any `orbit-cua-windows.log` beside the helper. Correlate failed operations, source and destination paths, Windows results and recovery. Attribute a lock to A only if the file or handle maps to its live service. Exit code 2 or a sharing violation alone cannot establish that.

## Verify restart and the first request

1. Record the new Desktop PID, creation time, canonical image path, ProductVersion, About version and journal version. Verify `workspace-ready`, the marked Session and saved setting. If restart has not occurred after 15 minutes, record the last event, elapsed time and surviving processes. Record any manual launch separately.
2. Before requesting CUA, hash `$diskHelper` again and compare it with HB. Record paths, hashes and surviving A PIDs for copies in `.old-*` and `.new-*`.
3. Read the Notepad marker from B. Retain all helper events since B started, including early probes or reuse. Correlate request time with the runtime-key pipe connection and read/write events to identify the serving PID. Compare both roles’ image paths, creation times, startup hashes and keys with B and HB. Record concurrent A and B services separately. On failure, preserve the error and last verified step.
4. If A survives, observe until it exits or until the configured idle timeout plus 60 seconds after the last connection closes. Record duration and path. Export PML, filtered CSV, journals, screenshots and Session evidence for both runs before restoring the VM.

## Classify the result

| Result | Evidence |
| --- | --- |
| Failed update | Host refused handoff or the installer failed to install B. Record the first failing step, exit, installation and rollback state. If B installed but restart or workspace startup failed, report that separately. |
| Partial update | Desktop is B but the installed helper is absent or has an unexpected hash, or the disk hash is HB but A served the first request. If both the path and digest identify B and the call failed, report a CUA failure after replacement. |
| Complete update | Installer exit 0, automatic restart into a usable B workspace, disk hash HB and a successful first read served by the B connector and service with matching paths, hashes and keys. Report residual idle A processes or directories separately. |
| Insufficient evidence | Indistinguishable hashes, missing activity during either click, missing installer exit, unidentified service PID or conflicting evidence. Keep verified findings and mark other fields unknown. |

Compare the runs only when the control succeeded and both active observations captured a request.

<a id="old-helper-control"></a>
## Failure control with an older helper

On Windows 11 x64 build 26300, the control used production NSIS directory replacement in a temporary installation and two real helpers with different hashes. A lacked the Job lifetime logic. A test program started the connector, read the marker through A, closed the Agent connection and connector, then verified the shared service was still alive. Directory backup returned Windows error 5 ten times. The installer exited with code 2 and A remained on disk. Backup and promotion succeeded when the helper had never started.
