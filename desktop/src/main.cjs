const { app, BrowserWindow, ipcMain, shell } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const crypto = require('node:crypto')
const desktopConfig = require('./services/config.cjs')

const isDev = process.argv.includes('--dev')
const devUrl = desktopConfig.devUrl
const frontendPort = desktopConfig.frontendPort
const backendPort = desktopConfig.backendPort
let backendProcess
let frontendServer

async function waitForUrl(url, attempts = 60) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
    } catch {
      // Backend or frontend is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return false
}

function contentType(filePath) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon',
  }
  return types[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

function startFrontendServer() {
  const frontendDir = app.isPackaged
    ? path.join(process.resourcesPath, 'frontend', 'dist')
    : path.join(__dirname, '..', '..', 'frontend', 'dist')

  frontendServer = http.createServer((request, response) => {
    const requestPath = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname)
    const relativePath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '')
    let filePath = path.resolve(frontendDir, relativePath)

    if (!filePath.startsWith(frontendDir + path.sep) && filePath !== frontendDir) {
      response.writeHead(403)
      response.end('Forbidden')
      return
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(frontendDir, 'index.html')
    }

    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(500)
        response.end('Unable to load the frontend')
        return
      }
      response.writeHead(200, { 'Content-Type': contentType(filePath) })
      response.end(data)
    })
  })

  return new Promise((resolve, reject) => {
    frontendServer.once('error', reject)
    frontendServer.listen(frontendPort, '127.0.0.1', resolve)
  })
}

async function startBackend() {
  const backendDir = app.isPackaged
    ? path.join(process.resourcesPath, 'backend')
    : path.join(__dirname, '..', '..', 'backend')
  const serverPath = path.join(backendDir, 'dist', 'server.js')
  const databasePath = path.join(app.getPath('userData'), desktopConfig.sqliteFileName)
  const secretPath = path.join(app.getPath('userData'), 'desktop-config.json')
  let desktopConfigFile = {}
  try {
    desktopConfigFile = JSON.parse(fs.readFileSync(secretPath, 'utf8'))
  } catch {
    desktopConfigFile = {}
  }
  if (typeof desktopConfigFile.jwtSecret !== 'string' || desktopConfigFile.jwtSecret.length < 32) {
    desktopConfigFile.jwtSecret = crypto.randomBytes(32).toString('hex')
    fs.mkdirSync(path.dirname(secretPath), { recursive: true })
    fs.writeFileSync(secretPath, JSON.stringify(desktopConfigFile, null, 2), 'utf8')
  }

  backendProcess = spawn(process.execPath, [serverPath], {
    cwd: backendDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(backendPort),
      CORS_ORIGINS: `http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:${frontendPort},http://localhost:${frontendPort}`,
      DB_DIALECT: 'sqlite',
      DB_STORAGE: databasePath,
      JWT_SECRET: desktopConfigFile.jwtSecret,
      JWT_EXPIRES_IN: '12h',
      SEED_ADMIN_EMAIL: 'admin@vallalar.local',
      SEED_ADMIN_PASSWORD: 'Admin@123',
    },
    stdio: 'pipe',
  })

  backendProcess.stdout?.on('data', (data) => console.log(`[backend] ${data}`))
  backendProcess.stderr?.on('data', (data) => console.error(`[backend] ${data}`))
  backendProcess.on('exit', (code) => {
    if (code !== 0) console.error(`Backend exited with code ${code}`)
  })

  return waitForUrl(`http://127.0.0.1:${backendPort}/api/v1/health`)
}

async function loadApplication(window) {
  if (!isDev) {
    await window.loadURL(`http://127.0.0.1:${frontendPort}`)
    return
  }

  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await window.loadURL(devUrl)
      return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }

  await window.loadURL('data:text/html,<h1>Unable to start the frontend</h1>')
}

async function createWindow() {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'desktop', 'assets', 'vallalar-logo.png')
    : path.join(__dirname, '..', 'assets', 'vallalar-logo.png')

  const window = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  await loadApplication(window)
}

app.setAppUserModelId('com.vallalar.fastfashion')
ipcMain.handle('desktop:ping', () => ({ status: 'ok', platform: process.platform }))

app.whenReady().then(async () => {
  if (!isDev) {
    const backendReady = await startBackend()
    await startFrontendServer()
    if (!backendReady) {
      const window = new BrowserWindow({ width: 700, height: 300 })
      await window.loadURL('data:text/html,<h1>Startup failed</h1><p>The local backend did not start.</p>')
      return
    }
  } else {
    const backendReady = await startBackend()
    if (!backendReady) {
      const window = new BrowserWindow({ width: 700, height: 300 })
      await window.loadURL('data:text/html,<h1>Startup failed</h1><p>The local backend did not start.</p>')
      return
    }
  }
  await createWindow()
})

app.on('window-all-closed', () => {
  if (backendProcess) backendProcess.kill()
  if (frontendServer) frontendServer.close()
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
