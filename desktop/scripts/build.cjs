const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const desktopDir = path.resolve(__dirname, '..')
const repositoryDir = path.resolve(desktopDir, '..')
const packagePath = path.join(desktopDir, 'package.json')
const lockPath = path.join(desktopDir, 'package-lock.json')
const changelogPath = path.join(repositoryDir, 'CHANGELOG.md')
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const portableOnly = args.includes('portable')
const mode = args.find((arg) => ['patch', 'minor', 'major'].includes(arg))
const explicitVersion = args.find((arg) => /^\d+\.\d+\.\d+$/.test(arg))

function incrementVersion(version, increment) {
  const parts = version.split('.').map(Number)
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
    throw new Error(`Invalid current desktop version: ${version}`)
  }

  if (increment === 'major') return `${parts[0] + 1}.0.0`
  if (increment === 'minor') return `${parts[0]}.${parts[1] + 1}.0`
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`
}

function run(command, commandArgs, cwd = desktopDir) {
  const result = spawnSync(command, commandArgs, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
const nextVersion = explicitVersion || incrementVersion(packageJson.version, mode || 'patch')

if (dryRun) {
  console.log(`Next desktop build version: ${nextVersion}`)
  process.exit(0)
}

packageJson.version = nextVersion
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8')

if (fs.existsSync(lockPath)) {
  const lockJson = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
  lockJson.version = nextVersion
  if (lockJson.packages && lockJson.packages['']) {
    lockJson.packages[''].version = nextVersion
  }
  fs.writeFileSync(lockPath, `${JSON.stringify(lockJson, null, 2)}\n`, 'utf8')
}

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'
run(npmCommand, ['--prefix', '../frontend', 'run', 'build'], desktopDir)
run(npmCommand, ['--prefix', '../backend', 'run', 'build'], desktopDir)

const releaseDir = path.join(repositoryDir, 'release-standalone', nextVersion)
fs.mkdirSync(releaseDir, { recursive: true })
const electronArgs = [
  'exec',
  '--',
  'electron-builder',
  '--win',
]
if (portableOnly) electronArgs.push('portable')
electronArgs.push(`--config.directories.output=${releaseDir}`)

run(npmCommand, electronArgs, desktopDir)

const date = new Date().toISOString().slice(0, 10)
const heading = `## [${nextVersion}] - ${date}\n`
const entry = [
  '',
  heading,
  '',
  '### Added',
  '',
  `- Desktop build artifacts generated in \`release-standalone/${nextVersion}/\`.`,
  `- Installer and portable executable use version ${nextVersion}.`,
  '',
].join('\n')

const changelog = fs.existsSync(changelogPath)
  ? fs.readFileSync(changelogPath, 'utf8')
  : '# Changelog\n'
const marker = '# Changelog\n'
const updated = changelog.startsWith(marker)
  ? `${marker}${entry}${changelog.slice(marker.length)}`
  : `# Changelog\n${entry}\n${changelog}`
fs.writeFileSync(changelogPath, updated, 'utf8')

console.log(`Desktop build ${nextVersion} completed: ${releaseDir}`)
