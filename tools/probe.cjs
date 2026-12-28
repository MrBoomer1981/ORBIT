const { app, BrowserWindow } = require('electron')
const { json2satrec, propagate } = require('satellite.js')
const fs = require('node:fs')
const path = require('node:path')

const points = []
for (const file of ['active', 'debris']) {
  const [header, ...lines] = fs
    .readFileSync('public/data/' + file + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
  const names = header.split(',')
  for (const line of lines) {
    const values = line.split(',')
    if (values.length !== names.length) continue
    const rec = json2satrec(Object.fromEntries(names.map((name, i) => [name, values[i]])))
    const p = propagate(rec, new Date('2026-12-19T09:00:00Z'))?.position
    if (p && Number.isFinite(p.x + p.y + p.z)) points.push(p.x, p.y, p.z)
  }
}
fs.mkdirSync('.qa', { recursive: true })
fs.writeFileSync('.qa/probe.js', 'window.points=' + JSON.stringify(points))
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  for (const engine of ['WebGL', 'WebGPU', 'Cesium']) {
    const win = new BrowserWindow({
      width: 980,
      height: 600,
      show: false,
      webPreferences: { backgroundThrottling: false },
    })
    win.webContents.on('console-message', (details) => console.log(details.message))
    const result = new Promise((resolve) => {
      const t = setTimeout(() => resolve('timeout'), 20000)
      win.on('page-title-updated', (_, title) => {
        if (title.startsWith('RESULT')) {
          clearTimeout(t)
          resolve(title)
        }
      })
    })
    await win.loadFile(path.join(__dirname, 'probe.html'), { query: { engine } })
    console.log(engine, await result)
    win.destroy()
  }
  app.quit()
})
