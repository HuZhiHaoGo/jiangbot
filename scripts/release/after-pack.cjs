const { existsSync } = require('node:fs')
const path = require('node:path')
const verifyPackagedPptRuntime = require('../verify/verify-packaged-ppt-runtime.cjs')
const { afterPack: verifyOfficeRuntime } = require('../verify/verify-office-runtime.cjs')
const { verifyAsarUnpack } = require('../verify/verify-asar-unpack.cjs')
const { verifyPackagedHarness } = require('../verify/verify-packaged-harness.cjs')

/** electron-builder afterPack: package-content gates run before signing. */
module.exports = async function afterPack(context) {
  const product = context.packager.appInfo.productFilename
  const resourcesDir = context.electronPlatformName === 'darwin' || context.electronPlatformName === 'mas'
    ? path.join(context.appOutDir, `${product}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources')
  // A reused Windows output directory can still contain shared SQL credentials.
  if (context.electronPlatformName === 'win32') {
    for (const file of ['token-usage-sql.json', 'write-token-usage.ps1']) {
      if (existsSync(path.join(resourcesDir, file))) {
        throw new Error(`Unexpected legacy resource ${file}. Rebuild in a clean output directory.`)
      }
    }
  }
  verifyAsarUnpack(resourcesDir)
  await verifyPackagedHarness(context)
  await verifyPackagedPptRuntime(context)
  await verifyOfficeRuntime(context)
}
