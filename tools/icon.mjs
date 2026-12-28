import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

if (process.platform !== 'darwin') throw new Error('Для создания ORBIT.icns нужен iconutil из macOS.')

const svg = readFileSync(new URL('../desktop/logo.svg', import.meta.url))
const build = resolve(import.meta.dirname, '../build')
mkdirSync(build, { recursive: true })
const staging = mkdtempSync(join(build, '.icon-'))
try {
  const iconset = join(staging, 'ORBIT.iconset')
  mkdirSync(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const filename = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`
      const renderer = new Resvg(svg, {
        fitTo: { mode: 'width', value: size * scale },
        font: { loadSystemFonts: false },
      })
      writeFileSync(join(iconset, filename), renderer.render().asPng())
    }
  }
  const output = join(staging, 'ORBIT.icns')
  execFileSync('/usr/bin/iconutil', ['--convert', 'icns', '--output', output, iconset])
  renameSync(output, join(build, 'ORBIT.icns'))
} finally {
  rmSync(staging, { recursive: true, force: true })
}
