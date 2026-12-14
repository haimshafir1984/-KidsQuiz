const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const { readJsonFile, writeJsonFile, validateLicense, findDownloadedLicense, readInstallerLicense } = require('./license.cjs')


function getLicensePath() {
  return path.join(app.getPath('userData'), 'license.json')
}

// המועד המאוחר ביותר שנראה במחשב (ר' license.cjs, החזרת שעון)
function getClockPath() {
  return path.join(app.getPath('userData'), 'clock.json')
}

function readLicenseFile() {
  const licensePath = getLicensePath()
  if (!fs.existsSync(licensePath)) return null
  return readJsonFile(licensePath)
}

function getLicenseStatus() {
  const licensePath = getLicensePath()
  const options = { persistPaths: [licensePath], userDataPath: app.getPath('userData'), clockPath: getClockPath() }
  let status = validateLicense(readLicenseFile(), options)
  // אין רישיון תקף: לוקחים לבד את זה שהגיע בתוך קובץ ההתקנה (גם אחרי חידוש מנוי),
  // ואם אין, קובץ רישיון שנשמר בתיקיית ההורדות
  if (!status.valid) {
    const fromInstaller = readInstallerLicense(app.getPath('userData'))
    const found = fromInstaller && validateLicense(fromInstaller).valid
      ? fromInstaller
      : findDownloadedLicense(app.getPath('downloads'))
    if (found && writeJsonFile(licensePath, found)) status = validateLicense(found, options)
  }
  return { isDesktop: true, required: true, licensePath, ...status }
}

async function importLicenseFromDialog() {
  const window = BrowserWindow.getFocusedWindow()
  const result = await dialog.showOpenDialog(window, {
    title: 'בחירת קובץ רישיון',
    properties: ['openFile'],
    filters: [
      { name: 'License Files', extensions: ['json', 'kql'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true, ...getLicenseStatus() }
  }

  const sourcePath = result.filePaths[0]
  const license = readJsonFile(sourcePath)
  const localPath = getLicensePath()

  if (!license) {
    return {
      canceled: false,
      isDesktop: true,
      required: true,
      licensePath: localPath,
      valid: false,
      reason: 'invalid_file',
      message: 'קובץ הרישיון שנבחר אינו תקין.',
    }
  }

  writeJsonFile(localPath, license)
  const validation = validateLicense(readJsonFile(localPath), { persistPaths: [localPath, sourcePath], userDataPath: app.getPath('userData'), clockPath: getClockPath() })

  return {
    canceled: false,
    isDesktop: true,
    required: true,
    licensePath: localPath,
    ...validation,
  }
}

function isAllowedNavigationUrl(targetUrl) {
  try {
    const target = new URL(targetUrl)
    if (target.protocol === 'file:') return true

    const devServerUrl = process.env.ELECTRON_START_URL
    if (devServerUrl && target.origin === new URL(devServerUrl).origin) return true

    return false
  } catch {
    return false
  }
}

function createMainWindow() {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1100,
    minHeight: 760,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())

  // חוסם פתיחת חלונות חדשים וניווט לכתובות חיצוניות - האפליקציה אינה זקוקה לאף אחד מהם
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedNavigationUrl(targetUrl)) {
      event.preventDefault()
    }
  })

  const devServerUrl = process.env.ELECTRON_START_URL
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl)
    return
  }

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html')
  mainWindow.loadURL(pathToFileURL(indexPath).toString())
}

ipcMain.handle('desktop:get-runtime-info', async () => ({
  isDesktop: true,
  platform: process.platform,
  version: app.getVersion(),
  userDataPath: app.getPath('userData'),
  licensePath: getLicensePath(),
}))
ipcMain.handle('desktop:get-license-status', async () => getLicenseStatus())
ipcMain.handle('desktop:import-license', async () => importLicenseFromDialog())
ipcMain.handle('desktop:get-offline-package-info', async () => ({
  isDesktop: true,
  productName: 'KidsQuiz Offline',
  outputDirectory: path.join(process.cwd(), 'release'),
}))

app.whenReady().then(() => {
  createMainWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
