"use strict";
const { app, BrowserWindow, BrowserView, dialog, shell, ipcMain, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");

const VALID_VIDEO_PROFILES = ["auto", "nvidia", "amd_intel", "opengl", "low_end"];
const gpuProfilePath = path.join(app.getPath("userData"), "gpu-profile.json");
function readVideoProfile() {
  const defaultProfile = process.platform === "win32" ? "nvidia" : "opengl";
  try {
    const raw = JSON.parse(fs.readFileSync(gpuProfilePath, "utf8"));
    const p = String(raw && raw.profile || defaultProfile).trim();
    if (VALID_VIDEO_PROFILES.includes(p)) return p;
  } catch (_) {}
  return defaultProfile;
}
function writeVideoProfile(profile) {
  const safe = VALID_VIDEO_PROFILES.includes(profile) ? profile : "auto";
  try {
    fs.mkdirSync(path.dirname(gpuProfilePath), { recursive: true });
    fs.writeFileSync(gpuProfilePath, JSON.stringify({ profile: safe, updatedAt: Date.now() }, null, 2), "utf8");
  } catch (_) {}
  return safe;
}

const activeVideoProfile = readVideoProfile();
if (activeVideoProfile === "nvidia") {
  app.commandLine.appendSwitch("use-angle", "d3d11");
  app.commandLine.appendSwitch("ignore-gpu-blocklist");
  app.commandLine.appendSwitch("enable-gpu-compositing");
  app.commandLine.appendSwitch("enable-accelerated-video-decode");
  app.commandLine.appendSwitch("enable-features", "D3D11VideoDecoder,MediaFoundationVideoDecoder,DirectCompositionUseNV12DecodeSwapChain,UseMultiPlaneFormatForHardwareVideo");
} else if (activeVideoProfile === "amd_intel") {
  app.commandLine.appendSwitch("use-angle", "d3d11");
  app.commandLine.appendSwitch("enable-gpu-compositing");
  app.commandLine.appendSwitch("enable-accelerated-video-decode");
  app.commandLine.appendSwitch("enable-features", "D3D11VideoDecoder");
} else if (activeVideoProfile === "opengl") {
  app.commandLine.appendSwitch("use-angle", "gl");
  app.commandLine.appendSwitch("enable-gpu-compositing");
  app.commandLine.appendSwitch("enable-accelerated-video-decode");
} else if (activeVideoProfile === "low_end") {
  app.commandLine.appendSwitch("disable-accelerated-video-decode");
  app.commandLine.appendSwitch("disable-gpu-vsync");
  app.commandLine.appendSwitch("use-angle", "swiftshader");
} else {
  app.commandLine.appendSwitch("use-angle", "d3d11");
  app.commandLine.appendSwitch("enable-gpu-compositing");
  app.commandLine.appendSwitch("enable-accelerated-video-decode");
  app.commandLine.appendSwitch("enable-features", "D3D11VideoDecoder,MediaFoundationVideoDecoder");
}
app.commandLine.appendSwitch("disk-cache-size", "268435456");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  let mainWindow = null;
  let plutoView = null;
  let plutoNavigationId = 0;
  let desktopService = null;
  let quitting = false;
  let dlnaController = null;
  const userDataDir = app.getPath("userData");
  fs.mkdirSync(userDataDir, { recursive: true });
  const logPath = path.join(userDataDir, "desktop.log");
  const windowConfigPath = path.join(userDataDir, "window-settings.json");
  let windowSaveTimer = null;

  function readWindowConfig() {
    try {
      const value = JSON.parse(fs.readFileSync(windowConfigPath, "utf8"));
      return {
        width: Number(value.width) || 1600,
        height: Number(value.height) || 900,
        maximized: value.maximized !== false
      };
    } catch (_) {
      return { width: 1600, height: 900, maximized: true };
    }
  }
  let windowConfig = readWindowConfig();
  function saveWindowConfig(patch) {
    windowConfig = Object.assign({}, windowConfig, patch || {});
    try { fs.writeFileSync(windowConfigPath, JSON.stringify(windowConfig, null, 2), "utf8"); }
    catch (e) { log("No se pudo guardar ventana:", e.message); }
  }
  function saveCurrentWindowBounds() {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized() || mainWindow.isFullScreen()) return;
    const bounds = mainWindow.getBounds();
    saveWindowConfig({ width: bounds.width, height: bounds.height, maximized: false });
  }
  function log() {
    const line = "[PORTUGUESA TV-3.1.96-PC] " + Array.from(arguments).map(x => String(x && x.stack || x)).join(" ") + "\n";
    try { fs.appendFile(logPath, line, "utf8", () => {}); } catch (_) {}
    try { console.log(line.trim()); } catch (_) {}
  }

  process.env.Portug_USERDATA_DIR = userDataDir;
  process.env.Portug_SERVICE_PORT = process.env.Portug_SERVICE_PORT || "8915";
  process.env.Portug_RELAY_PORT = process.env.Portug_RELAY_PORT || "8795";
  if (!process.env.Portug_FFMPEG_PATH) {
    try {
      let ffmpegPath = require("ffmpeg-static");
      if (app.isPackaged && ffmpegPath) {
        const unpackedPath = ffmpegPath.replace(
          `${path.sep}app.asar${path.sep}`,
          `${path.sep}app.asar.unpacked${path.sep}`
        );
        if (unpackedPath !== ffmpegPath && fs.existsSync(unpackedPath)) ffmpegPath = unpackedPath;
      }
      if (ffmpegPath && fs.existsSync(ffmpegPath)) process.env.Portug_FFMPEG_PATH = ffmpegPath;
    } catch (_) {}
  }
  process.on("uncaughtException", err => log("uncaughtException", err));
  process.on("unhandledRejection", err => log("unhandledRejection", err));

  function waitForService(timeoutMs) {
    const started = Date.now();
    return new Promise((resolve, reject) => {
      function check() {
        const req = http.get("http://127.0.0.1:" + process.env.Portug_SERVICE_PORT + "/ping?q=%7B%7D", res => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", chunk => (body += chunk));
          res.on("end", () => {
            try {
              const value = JSON.parse(body);
              if (value && value.returnValue) return resolve(value);
            } catch (_) {}
            retry();
          });
        });
        req.on("error", retry);
        req.setTimeout(900, () => req.destroy());
      }
      function retry() {
        if (Date.now() - started > timeoutMs) {
          return reject(new Error("El servicio local 3.1.96 no inició en el puerto " + process.env.Portug_SERVICE_PORT));
        }
        setTimeout(check, 250);
      }
      check();
    });
  }

  function isOfficialPlutoOrigin(targetUrl) {
    try {
      const parsed = new URL(targetUrl);
      return parsed.protocol === "https:" &&
        (parsed.hostname === "pluto.tv" || parsed.hostname === "www.pluto.tv");
    } catch (_) {
      return false;
    }
  }

  function isOfficialPlutoTitleUrl(targetUrl) {
    if (!isOfficialPlutoOrigin(targetUrl)) return false;
    const parsed = new URL(targetUrl);
    return /^\/latam\/movies\/[^/]+\/?$/.test(parsed.pathname) ||
      /^\/latam\/shows\/[^/]+\/?(?:season\/\d+\/?|episode\/[^/]+\/?)?$/.test(parsed.pathname);
  }

  function notifyPlutoViewState(open, message) {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return;
    mainWindow.webContents.send("portug:pluto:state", {
      open: !!open,
      message: String(message || "")
    });
  }

  function installOfficialAdSkip(view) {
    const script = `(() => {
      if (!document.documentElement || window.__portuguesaOfficialAdSkipObserver) return false;
      const isSkipLabel = value => {
        const label = String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")
          .trim().replace(/\\s+/g, " ").toLowerCase();
        return /^(?:skip(?: this)? ad(?:vertisement)?s?|saltar anuncio|omitir anuncio|pular anuncio|ignorar anuncio)$/.test(label);
      };
      const skipIfAvailable = () => {
        const controls = document.querySelectorAll('button,[role="button"],a');
        for (const control of controls) {
          const label = control.getAttribute("aria-label") || control.getAttribute("title") ||
            control.innerText || control.textContent;
          if (!isSkipLabel(label) || control.disabled ||
              control.getAttribute("aria-disabled") === "true" ||
              control.dataset.portuguesaAdSkipClicked === "1") continue;
          const style = getComputedStyle(control);
          if (!control.getClientRects().length || style.visibility === "hidden" || style.display === "none") continue;
          control.dataset.portuguesaAdSkipClicked = "1";
          control.click();
          return true;
        }
        return false;
      };
      const observer = new MutationObserver(skipIfAvailable);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["aria-label", "aria-disabled", "class", "disabled", "style", "title"],
        characterData: true,
        childList: true,
        subtree: true
      });
      window.__portuguesaOfficialAdSkipObserver = observer;
      skipIfAvailable();
      return true;
    })()`;
    view.webContents.executeJavaScript(script).catch(err => {
      if (plutoView === view) log("No se pudo activar la omisión de anuncios permitida por Pluto TV:", err);
    });
  }

  function layoutPlutoView() {
    if (!mainWindow || mainWindow.isDestroyed() || !plutoView || plutoView.webContents.isDestroyed()) return;
    const [width, height] = mainWindow.getContentSize();
    const toolbarHeight = 56;
    plutoView.setBounds({
      x: 0,
      y: toolbarHeight,
      width: Math.max(0, width),
      height: Math.max(0, height - toolbarHeight)
    });
  }

  function closePlutoPlaybackView() {
    const view = plutoView;
    if (!view) return false;
    plutoView = null;
    plutoNavigationId++;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.removeBrowserView(view);
    if (!view.webContents.isDestroyed()) view.webContents.destroy();
    notifyPlutoViewState(false, "");
    return true;
  }

  function clickOfficialPlaybackButton(view, navigationId) {
    const script = `(() => new Promise(resolve => {
      let attempts = 0;
      const check = () => {
        const path = location.pathname;
        if (!/^https:\\/\\/(www\\.)?pluto\\.tv$/.test(location.origin) ||
            !/^\\/latam\\/(movies|shows)\\/[^/]+\\/?$/.test(path)) {
          resolve(false);
          return;
        }
        const consent = Array.from(document.querySelectorAll(
          '#onetrust-banner-sdk, #ketch-banner, [data-testid*="consent"], [role="dialog"], [role="alertdialog"], [aria-modal="true"]'
        )).some(element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        });
        const button = document.querySelector('[data-testid="main-cta"]');
        if (!consent && button && button.getClientRects().length && !button.disabled) {
          button.click();
          resolve(true);
          return;
        }
        if (++attempts >= 40) {
          resolve(false);
          return;
        }
        setTimeout(check, 250);
      };
      check();
    }))()`;

    view.webContents.executeJavaScript(script).then(clicked => {
      if (plutoView !== view || navigationId !== plutoNavigationId) return;
      notifyPlutoViewState(true, clicked
        ? "Solo se saltarán anuncios cuando Pluto TV muestre su control oficial."
        : "Los anuncios sin opción oficial para saltar forman parte de la señal de Pluto TV.");
    }).catch(err => {
      if (plutoView !== view || navigationId !== plutoNavigationId) return;
      log("No se pudo iniciar la reproducción oficial de Pluto TV:", err);
      notifyPlutoViewState(true, "No se pudo iniciar automáticamente. Usa los controles oficiales de Pluto TV.");
    });
  }

  function openPlutoPlaybackView(targetUrl) {
    if (!isOfficialPlutoTitleUrl(targetUrl)) return false;
    const safeUrl = new URL(targetUrl).href;
    if (!mainWindow || mainWindow.isDestroyed()) return false;

    if (!plutoView || plutoView.webContents.isDestroyed()) {
      const view = new BrowserView({
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true
        }
      });
      plutoView = view;
      mainWindow.addBrowserView(view);
      view.webContents.on("did-finish-load", () => {
        if (plutoView === view && isOfficialPlutoOrigin(view.webContents.getURL())) {
          installOfficialAdSkip(view);
        }
      });
      view.webContents.setWindowOpenHandler(({ url }) => {
        if (isOfficialPlutoOrigin(url)) {
          view.webContents.loadURL(url).catch(err => log("No se pudo navegar en Pluto TV:", err));
        }
        return { action: "deny" };
      });
      view.webContents.on("will-navigate", (event, url) => {
        if (isOfficialPlutoOrigin(url)) return;
        event.preventDefault();
      });
      view.webContents.on("will-redirect", (event, url) => {
        if (!isOfficialPlutoOrigin(url)) event.preventDefault();
      });
      view.webContents.on("did-fail-load", (_event, errorCode, description, _url, isMainFrame) => {
        if (isMainFrame && errorCode !== -3 && plutoView === view) {
          log("No se pudo cargar Pluto TV:", errorCode, description);
          notifyPlutoViewState(true, "No se pudo cargar la página oficial de Pluto TV.");
        }
      });
    }

    layoutPlutoView();
    const view = plutoView;
    const navigationId = ++plutoNavigationId;
    notifyPlutoViewState(true, "Abriendo Pluto TV…");
    view.webContents.loadURL(safeUrl).then(() => {
      if (plutoView === view && navigationId === plutoNavigationId) {
        clickOfficialPlaybackButton(view, navigationId);
      }
    }).catch(err => {
      if (navigationId !== plutoNavigationId) return;
      log("No se pudo abrir Pluto TV:", err);
      notifyPlutoViewState(true, "No se pudo cargar la página oficial de Pluto TV.");
    });
    return true;
  }

  async function createWindow() {
    const savedWidth = Math.max(960, Math.min(7680, Number(windowConfig.width) || 1600));
    const savedHeight = Math.max(540, Math.min(4320, Number(windowConfig.height) || 900));
    mainWindow = new BrowserWindow({
      width: savedWidth,
      height: savedHeight,
      minWidth: 960,
      minHeight: 540,
      resizable: true,
      maximizable: true,
      show: false,
      backgroundColor: "#000000",
      title: "PORTUGUESA TV",
      autoHideMenuBar: true,
      icon: path.join(__dirname, "build", "icon.ico"),
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true
      }
    });
    mainWindow.webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      const ctrlEnter = !!input.control && input.key === "Enter";
      if (input.key === "F11" || ctrlEnter) {
        event.preventDefault();
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      }
    });
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isOfficialPlutoTitleUrl(url)) openPlutoPlaybackView(url);
      else if (/^https?:/i.test(url)) shell.openExternal(url).catch(err => log("openExternal", err));
      return { action: "deny" };
    });
    mainWindow.webContents.on("will-navigate", (event, url) => {
      if (!url.startsWith("file://")) event.preventDefault();
    });
    let shown = false;
    function revealWindow(reason) {
      if (shown || !mainWindow || mainWindow.isDestroyed()) return;
      shown = true;
      log("mostrando ventana (" + reason + ")");
      if (windowConfig.maximized !== false) mainWindow.maximize();
      else mainWindow.center();
      mainWindow.show();
      mainWindow.focus();
    }
    mainWindow.once("ready-to-show", () => revealWindow("ready-to-show"));
    mainWindow.webContents.once("dom-ready", () => {
      log("dom-ready");
      revealWindow("dom-ready");
    });
    mainWindow.webContents.on("did-finish-load", () => {
      log("did-finish-load");
      revealWindow("did-finish-load");
    });
    mainWindow.webContents.on("did-fail-load", (_e, code, desc, url) => {
      log("did-fail-load", code, desc, url);
      revealWindow("did-fail-load");
    });
    mainWindow.webContents.on("render-process-gone", (_e, details) => log("render-process-gone", details && details.reason));
    mainWindow.webContents.on("console-message", (_e, level, message, line, sourceId) => {
      if (level >= 2 && !/passive event listener/i.test(String(message || ""))) {
        log("renderer[" + level + "]", message, sourceId + ":" + line);
      }
    });
    mainWindow.on("resize", () => {
      layoutPlutoView();
      if (windowSaveTimer) clearTimeout(windowSaveTimer);
      windowSaveTimer = setTimeout(saveCurrentWindowBounds, 350);
    });
    mainWindow.on("maximize", () => saveWindowConfig({ maximized: true }));
    mainWindow.on("unmaximize", () => saveWindowConfig({ maximized: false }));
    mainWindow.on("close", saveCurrentWindowBounds);
    mainWindow.on("closed", () => {
      if (plutoView && !plutoView.webContents.isDestroyed()) plutoView.webContents.destroy();
      plutoView = null;
      mainWindow = null;
    });
    const fallbackReveal = setTimeout(() => revealWindow("timeout-fallback"), 2500);
    mainWindow.once("show", () => clearTimeout(fallbackReveal));
    mainWindow.loadFile(path.join(__dirname, "ui", "index.html")).catch(err => {
      log("loadFile error", err);
      revealWindow("loadFile-error");
    });
  }

  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const ffmpegPath = process.env.Portug_FFMPEG_PATH || "";
      dlnaController = new (require("./desktop-dlna"))({ log, ffmpegPath });
      ipcMain.handle("portug:dlna:discover", async event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        return dlnaController.discover();
      });
      ipcMain.handle("portug:dlna:cast", async (event, payload) => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        return dlnaController.castWithDevice(payload || {});
      });
      ipcMain.handle("portug:dlna:stop", async event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        return dlnaController.stop(true);
      });
      ipcMain.handle("portug:pluto:back", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        if (!plutoView || plutoView.webContents.isDestroyed()) return { ok: false };
        if (plutoView.webContents.canGoBack()) plutoView.webContents.goBack();
        else closePlutoPlaybackView();
        return { ok: true };
      });
      ipcMain.handle("portug:pluto:close", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        return { ok: closePlutoPlaybackView() };
      });
      ipcMain.handle("portug:window:toggle-fullscreen", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
        return mainWindow.isFullScreen();
      });
      ipcMain.handle("portug:window:is-fullscreen", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        return !!mainWindow.isFullScreen();
      });
      ipcMain.handle("portug:window:get-info", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        const bounds = mainWindow.getBounds();
        const work = screen.getDisplayMatching(bounds).workAreaSize;
        return {
          width: bounds.width, height: bounds.height,
          maximized: mainWindow.isMaximized(), fullscreen: mainWindow.isFullScreen(),
          workAreaWidth: work.width, workAreaHeight: work.height,
          maxWidth: Math.max(960, work.width - 24), maxHeight: Math.max(540, work.height - 32)
        };
      });
      ipcMain.handle("portug:window:set-size", (event, payload) => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        const width = Math.round(Number(payload && payload.width));
        const height = Math.round(Number(payload && payload.height));
        if (!Number.isFinite(width) || !Number.isFinite(height) || width < 960 || height < 540) return { ok: false };
        if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        mainWindow.setSize(width, height);
        mainWindow.center();
        saveWindowConfig({ width, height, maximized: false });
        return { ok: true, width, height };
      });
      ipcMain.handle("portug:window:maximize", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
        mainWindow.maximize();
        saveWindowConfig({ maximized: true });
        return { ok: true };
      });
      ipcMain.handle("portug:video-profile:get", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        return { active: activeVideoProfile, saved: readVideoProfile() };
      });
      ipcMain.handle("portug:video-profile:set", (event, payload) => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        const saved = writeVideoProfile(payload && payload.profile);
        return { ok: true, active: activeVideoProfile, saved, needsRestart: saved !== activeVideoProfile };
      });
      ipcMain.handle("portug:app:relaunch", event => {
        if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("No autorizado");
        app.relaunch();
        app.exit(0);
        return { ok: true };
      });

      desktopService = require("./service/index.js");
      await waitForService(12000);
      log("servicio local 3.1.96 listo en puerto " + process.env.Portug_SERVICE_PORT);
      await createWindow();
    } catch (err) {
      log("startup", err);
      await dialog.showMessageBox({
        type: "error",
        title: "PORTUGUESA TV 3.1.96 no pudo iniciar",
        message: err.message || String(err),
        detail: "Comprueba que el puerto 8915 no esté ocupado. Log: " + logPath,
        buttons: ["Cerrar"]
      });
      app.quit();
    }
  });

  app.on("before-quit", () => {
    if (quitting) return;
    quitting = true;
    try { dlnaController && dlnaController.shutdown && dlnaController.shutdown(); } catch (_) {}
    try { desktopService && desktopService.shutdown && desktopService.shutdown(); } catch (_) {}
  });
  app.on("window-all-closed", () => app.quit());
}
