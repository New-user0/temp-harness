/** Operator-controlled qualification using the real workspace; synthetic payloads never execute. */
import { app, BrowserWindow, Menu, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Keep the private workspace open until the operator closes the control window or exits the application.
 * @param {object} options Real workspace and fixture-owned delivery, task, and installation controls.
 * @returns {Promise<void>} Resolves after operator exit and removal of control listeners.
 */
export async function runInteractiveUpdates({ mainWindow, server, fixture, checkMenu, control, root }) {
  const panel = new BrowserWindow({ title: 'Local update test controls', width: 640, height: 460,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } })
  const finished = Promise.withResolvers()
  const finish = () => finished.resolve()
  panel.once('closed', finish)
  app.once('before-quit', finish)
  let closing = false
  const originalInstall = fixture.updater.quitAndInstall
  fixture.updater.quitAndInstall = (...args) => {
    fixture.installations.push(args)
    void dialog.showMessageBox(panel, { type: 'info', title: 'Local update test complete',
      message: 'Download, verification, installation confirmation and task shutdown completed.',
      detail: 'The test intercepted the installer. The app did not install an update or restart. Run the command again to start another test.',
      buttons: ['End test'] }).then(finish).catch(finish)
  }
  const action = (label, operation) => ({ label, click: () => {
    if (closing) return
    void Promise.resolve().then(operation).catch(error => {
      console.error(error)
      if (!panel.isDestroyed()) dialog.showErrorBox('Local test failed', String(error))
    })
  } })
  const select = mode => server.select(mode, '0.1.6-nightly.1')
  select('hold-download')
  const check = () => checkMenu.click()
  panel.setMenu(Menu.buildFromTemplate([
    { label: 'Update scenarios', submenu: [
      action('Optional update (pause download)', () => { server.policy('clear'); select('hold-download'); check() }),
      action('Required update (pause download)', () => { server.policy('force'); select('hold-download'); check() }),
      action('Resume download and verify the update', () => server.release()),
      { type: 'separator' },
      action('Fail verification on next download', () => select('corrupt')),
      action('Return HTTP 404 on next download', () => select('download-404')),
      action('Restore normal downloads', () => select('healthy')),
      action('Fail update check', () => { select('feed-404'); check() }),
      action('No updates available (before download)', () => { server.select('healthy', '0.1.5-rc.1'); check() }),
      action('Remove update requirement', () => { server.policy('clear'); check() }),
    ] },
    { label: 'Task status', submenu: [
      action('Queue task', () => control('queue')),
      action('Clear queued tasks', () => control('clear')),
      action('Simulate task shutdown failure for this test', () => control('hold-shutdown')),
    ] },
    { label: 'Window', submenu: [
      action('Return to app', () => { mainWindow.restore(); mainWindow.show(); mainWindow.focus() }),
      action('End test', finish),
    ] },
  ]))
  try {
    await panel.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="en">
      <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
      <style>body{font:16px/1.8 system-ui;padding:24px;color:#222}h2{margin-top:0}strong{color:#165dff}</style>
      <h2>Manual update test with the installer disabled</h2>
      <p>Choose an optional or required update in <strong>Update scenarios</strong>, then click Download in the app.</p>
      <p>The download pauses for inspection. Select <strong>Resume download and verify the update</strong> to continue.</p>
      <p>Use <strong>Task status</strong> to queue a task and check the installation warning. Select failure modes before downloading.</p>
      <p>Test data and the update server are local. Close this window to end the test. Run the command again to reset it.</p>
      </html>`)}`)
    console.log(`Interactive updater ready: ${root}`)
    await finished.promise
    closing = true
    await writeFile(join(root, 'interactive-result.json'), JSON.stringify({ installerExecuted: false,
      interceptedInstallations: fixture.installations.length, phases: fixture.states.map(state => state.phase) }, null, 2) + '\n')
  } finally {
    closing = true
    fixture.updater.quitAndInstall = originalInstall
    app.off('before-quit', finish)
    panel.off('closed', finish)
    if (!panel.isDestroyed()) panel.destroy()
  }
}
