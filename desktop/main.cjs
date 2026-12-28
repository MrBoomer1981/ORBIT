const {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  net,
  screen,
  Menu,
  Notification,
  shell,
} = require('electron')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const path = require('node:path')
const testing = !app.isPackaged && process.argv.includes('--orbit-test')
app.setName('ORBIT')
const scheme = 'orbit'
protocol.registerSchemesAsPrivileged([
  { scheme, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
])
const root = path.resolve(__dirname, '../dist')
function serve() {
  protocol.handle(scheme, (req) => {
    const url = new URL(req.url)
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname))
    if (url.hostname !== 'app' || !file.startsWith(root + path.sep))
      return new Response('', { status: 403 })
    return net.fetch(pathToFileURL(file).href)
  })
}
const fetchEvents = require('./feeds.cjs').transport((url, options) => net.fetch(url, options))
function appOnly(event) {
  if (
    testing ||
    !event.senderFrame?.url.startsWith('orbit://app/') ||
    event.senderFrame !== event.sender.mainFrame
  )
    throw Error('Unavailable')
}
ipcMain.handle('events', (event, source) => {
  appOnly(event)
  return fetchEvents(source)
})
ipcMain.handle('citation', (event, id) => {
  appOnly(event)
  if (typeof id !== 'string') throw Error('Invalid source')
  if (/^gcn:[1-9]\d{0,7}$/.test(id))
    return shell.openExternal('https://gcn.nasa.gov/circulars/' + id.slice(4))
  if (/^noaa:\d+$/.test(id))
    return shell.openExternal('https://www.swpc.noaa.gov/products/goes-x-ray-flux')
  // Only public scientific references linked from the bundled system guide.
  if (
    /^https:\/\/(?:doi\.org\/10\.|science\.nasa\.gov\/(?:missions?|universe)\/|www\.eso\.org\/public\/|esahubble\.org\/images\/|exoplanetarchive\.ipac\.caltech\.edu\/overview\/|creativecommons\.org\/licenses\/by\/)[a-zA-Z0-9._%/-]+$/.test(
      id,
    )
  )
    return shell.openExternal(id)
  throw Error('Unknown source')
})
let lastNotice = 0
ipcMain.handle('notify', (event, text) => {
  appOnly(event)
  if (!Notification.isSupported() || typeof text !== 'string' || Date.now() - lastNotice < 2000)
    return false
  lastNotice = Date.now()
  const web = event.sender
  const n = new Notification({ title: 'ORBIT · События', body: text.slice(0, 200), silent: true })
  n.once('click', () => {
    if (web.isDestroyed()) return
    const win = BrowserWindow.fromWebContents(web)
    win?.show()
    win?.focus()
    web.send('inbox')
  })
  n.once('failed', () => {
    if (!web.isDestroyed()) web.send('notify-failed')
  })
  n.show()
  return true
})
let nextRequest = 0
ipcMain.handle('catalog', async (event) => {
  if (!event.senderFrame?.url.startsWith('orbit://app/') || Date.now() < nextRequest || testing)
    throw Error('catalog unavailable')
  nextRequest = Date.now() + 7200000
  const files = []
  for (const filter of ['GROUP=active', 'NAME=%20DEB']) {
    const res = await net.fetch(
      'https://celestrak.org/NORAD/elements/gp.php?' + filter + '&FORMAT=CSV',
      {
        redirect: 'error',
        signal: AbortSignal.timeout(25000),
        credentials: 'omit',
      },
    )
    if (res.status !== 200) throw Error('CelesTrak HTTP ' + res.status)
    files.push(await res.text())
  }
  return files
})
ipcMain.handle(
  'memory',
  () => app.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024,
)
function create() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    title: 'ORBIT',
    backgroundColor: '#020407',
    width: testing ? 1380 : Math.min(1680, width),
    height: testing ? 850 : Math.min(1080, height),
    minWidth: 890,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 19 },
    show: !testing,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: !testing,
    },
  })
  const web = win.webContents
  web.on('will-navigate', (e) => {
    // The local atlas switch changes the fragment before reloading this page.
    const local = e.url === 'orbit://app/index.html' || e.url === 'orbit://app/index.html#classic'
    if (!local || e.url !== web.getURL()) e.preventDefault()
  })
  web.setWindowOpenHandler(() => ({ action: 'deny' }))
  web.session.setPermissionRequestHandler((_web, _permission, done) => done(false))
  if (testing) {
    const qa = path.join(process.cwd(), '.qa')
    fs.mkdirSync(qa, { recursive: true })
    const errors = []
    const timeout = setTimeout(() => {
      console.error('timeout', errors)
      app.exit(1)
    }, 330000)
    web.on('console-message', (e) => {
      if (e.level === 'error') errors.push(e.message)
      console.log(e.level, e.message)
    })
    ipcMain.handle('check', async (_ev, step, data) => {
      console.log(step, JSON.stringify(data))
      if (step === 'layout-compact' || step === 'layout-restore') {
        win.setSize(...(step === 'layout-compact' ? [890, 600] : [1380, 850]))
        return
      }
      if (step === 'complete' || step === 'failed') {
        clearTimeout(timeout)
        fs.writeFileSync(path.join(qa, 'report.json'), JSON.stringify({ data, errors }, null, 2))
        setTimeout(() => app.exit(errors.length || step === 'failed' ? 1 : 0), 100)
        return
      }
      if (!/^[a-z0-9-]+$/.test(step)) throw Error('bad name')
      const img = await web.capturePage()
      fs.writeFileSync(path.join(qa, step + '.png'), img.toPNG())
      fs.writeFileSync(path.join(qa, step + '-sm.png'), img.resize({ width: 1320 }).toPNG())
    })
  }
  const url = new URL('orbit://app/index.html')
  if (testing) {
    url.searchParams.set('test', '1')
    for (const suite of ['navigation', 'neighborhood']) {
      if (process.argv.includes('--' + suite)) url.searchParams.set(suite, '1')
    }
  }
  win.loadURL(url.href)
}
app.whenReady().then(() => {
  serve()
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]),
  )
  create()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) create()
  })
})
app.on('window-all-closed', () => app.quit())
