// Post-build script: embed icon into exe using rcedit (npm package)
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs')
const path = require('path')

const distDir = path.join(__dirname, 'dist', 'win-unpacked')
const exePath = path.join(distDir, 'relax-app.exe')
const icoPath = path.join(__dirname, 'build', 'icon.ico')

if (!fs.existsSync(exePath)) {
  console.log('exe not found, skipping icon embed')
  process.exit(0)
}
if (!fs.existsSync(icoPath)) {
  console.log('ico file not found, skipping icon embed')
  process.exit(0)
}

;(async () => {
  try {
    console.log('Embedding icon into exe...')

    // rcedit npm 包导出 { rcedit: asyncFunction }
    const { rcedit } = require('rcedit')
    await rcedit(exePath, { icon: icoPath })

    console.log('Icon embedded successfully!')
  } catch (err) {
    console.error('Failed to embed icon:', err.message)
    process.exit(1)
  }
})()
