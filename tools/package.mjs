import './icon.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { packager } from '@electron/packager'

if (process.platform !== 'darwin') throw new Error('Для локальной подписи ORBIT.app нужна macOS.')
const root = resolve(import.meta.dirname, '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const icon = join(root, 'build', 'ORBIT.icns')
const [output] = await packager({
  dir: root,
  out: join(root, 'build', version),
  platform: 'darwin',
  arch: 'arm64',
  // Verify a cached runtime against the checksums shipped by the installed
  // Electron package, including when GitHub is unavailable.
  download: {
    checksums: JSON.parse(readFileSync(join(root, 'node_modules/electron/checksums.json'), 'utf8')),
  },
  name: 'ORBIT',
  extraResource: [join(root, 'node_modules/electron/dist/LICENSES.chromium.html')],
  appBundleId: 'local.project-orbit.desktop',
  appCategoryType: 'public.app-category.reference',
  icon: existsSync(icon) ? icon : undefined,
  overwrite: true,
  asar: true,
  // Vite bundles all renderer dependencies. The main process uses only built-ins.
  prune: false,
  ignore: /^\/(?!package\.json$|(?:desktop|dist)(?:\/|$))/,
  // Local ad-hoc signing only, with no Developer ID, keychain selection or timestamp service.
  osxSign: {
    identity: '-',
    identityValidation: false,
    preEmbedProvisioningProfile: false,
    preAutoEntitlements: false,
    continueOnError: false,
    optionsForFile: () => ({
      timestamp: 'none',
      hardenedRuntime: false,
      entitlements: ['com.apple.security.cs.allow-jit'],
    }),
  },
})
console.log(join(output, 'ORBIT.app'))
