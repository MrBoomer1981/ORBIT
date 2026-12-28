const { spawn } = require('node:child_process')
const path = require('node:path')
delete process.env.ELECTRON_RUN_AS_NODE
const args = process.argv.slice(2)
// Keep automated checks out of the running desktop client's IndexedDB and preferences.
if (args.includes('--orbit-test') || args.includes('tools/probe.cjs')) {
  args.push('--user-data-dir=' + path.resolve('.qa', 'profile'))
}
const child = spawn(require('electron'), args, { stdio: 'inherit' })
child.on('close', (code) => (process.exitCode = code ?? 1))
