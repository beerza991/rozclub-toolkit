// ==UserScript==
// @name         ROZ Bot HUD (iPad)
// @namespace    com.local.rozclub.hud.ipad
// @version      2.4
// @description  Draggable HUD (Full/Compact/Pill) + Event Shield + Wake Lock + No-FS + Touch Lock + Eco FPS + DPR Cap
// @match        *://*.rozclub.com/*
// @run-at       document-start
// @inject-into  page
// @updateURL    https://raw.githubusercontent.com/beerza991/rozclub-toolkit/main/ipad/roz-bot-hud-ipad.user.js
// @downloadURL  https://raw.githubusercontent.com/beerza991/rozclub-toolkit/main/ipad/roz-bot-hud-ipad.user.js
// @grant        none
// ==/UserScript==

(() => {
  if (window.top !== window.self) return;

  const VERSION = "v2.4";
  const VER_NUM = "2.4";
  const RAW_URL = "https://raw.githubusercontent.com/beerza991/rozclub-toolkit/main/ipad/roz-bot-hud-ipad.user.js";
  const ANDROID_UA = "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

  function installPerfHook() {
    if (window.__ROZ_PERF_HOOKED) return;
    window.__ROZ_PERF_HOOKED = true;
    const FPS_KEY = "roz_fps_cap";
    const DPR_KEY = "roz_dpr_mode";
    const NOFS_KEY = "roz_ipad_nofs";
    let blockFs = true;
    try {
      const sn = localStorage.getItem(NOFS_KEY);
      if (sn === "0") blockFs = false;
    } catch (_) {}
    const origReqFS = Element.prototype.requestFullscreen;
    const origWebkitReqFS = Element.prototype.webkitRequestFullscreen;
    function guardedReqFS() {
      if (blockFs) return Promise.resolve();
      return origReqFS ? origReqFS.apply(this, arguments) : Promise.resolve();
    }
    function guardedWebkitReqFS() {
      if (blockFs) return Promise.resolve();
      return origWebkitReqFS ? origWebkitReqFS.apply(this, arguments) : Promise.resolve();
    }
    try {
      if (origReqFS) Element.prototype.requestFullscreen = guardedReqFS;
      if (origWebkitReqFS) Element.prototype.webkitRequestFullscreen = guardedWebkitReqFS;
    } catch (_) {}
    const origRAF = window.requestAnimationFrame.bind(window);
    const origCAF = window.cancelAnimationFrame.bind(window);
    const nativeDpr = window.devicePixelRatio || 1;
    let fpsCap = 0;
    let dprMode = "native";
    try {
      const sf = parseInt(localStorage.getItem(FPS_KEY) || "0", 10);
      if (sf === 10 || sf === 15 || sf === 30) fpsCap = sf;
      const sd = localStorage.getItem(DPR_KEY);
      if (sd === "1" || sd === "0.75" || sd === "0.5" || sd === "native") dprMode = sd;
    } catch (_) {}
    try {
      Object.defineProperty(window, "devicePixelRatio", {
        get() {
          if (dprMode === "native") return nativeDpr;
          const v = parseFloat(dprMode);
          return Number.isFinite(v) && v > 0 ? v : nativeDpr;
        },
        configurable: true
      });
    } catch (_) {}
    let rafQueue = [], rafScheduled = false, lastDispatch = 0, nextFakeId = 1000000;
    const cancelledIds = new Set();
    let nativeFrames = 0, gameFrames = 0, currentFps = 0, lastFpsTs = performance.now();
    function pump(ts) {
      rafScheduled = false;
      if (fpsCap > 0 && ts - lastDispatch < (1000 / fpsCap) - 2) {
        rafScheduled = true; origRAF(pump); return;
      }
      lastDispatch = ts;
      if (rafQueue.length > 0) {
        gameFrames++;
        const batch = rafQueue; rafQueue = [];
        for (let i = 0; i < batch.length; i++) {
          const item = batch[i];
          if (cancelledIds.has(item.id)) { cancelledIds.delete(item.id); continue; }
          try { item.cb(ts); } catch (_) {}
        }
      }
    }
    function applyRafHook() {
      if (fpsCap > 0) {
        window.requestAnimationFrame = function(cb) {
          const id = nextFakeId++;
          rafQueue.push({ id, cb });
          if (!rafScheduled) { rafScheduled = true; origRAF(pump); }
          return id;
        };
        window.cancelAnimationFrame = function(id) {
          if (id >= 1000000) cancelledIds.add(id); else origCAF(id);
        };
      } else {
        window.requestAnimationFrame = origRAF;
        window.cancelAnimationFrame = origCAF;
      }
    }
    applyRafHook();
    let lastMonitorTs = performance.now(), wasHidden = document.hidden, gpuLost = false;
    const stallTimestamps = [];
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) wasHidden = true;
      else { lastMonitorTs = performance.now(); setTimeout(() => { wasHidden = false; }, 500); }
    });
    document.addEventListener("webglcontextlost", () => { gpuLost = true; }, true);
    document.addEventListener("webglcontextrestored", () => { gpuLost = false; }, true);
    function monitorTick(ts) {
      nativeFrames++;
      const dt = ts - lastMonitorTs; lastMonitorTs = ts;
      const threshold = fpsCap > 0 ? Math.max(55, (1000 / fpsCap) * 1.8) : 50;
      if (!wasHidden && !document.hidden && dt > threshold && dt < 5000) stallTimestamps.push(Date.now());
      const elapsed = (ts - lastFpsTs) / 1000;
      if (elapsed >= 0.5) {
        const count = fpsCap > 0 ? (gameFrames > 0 ? gameFrames : nativeFrames) : nativeFrames;
        currentFps = Math.round(count / elapsed);
        nativeFrames = 0; gameFrames = 0; lastFpsTs = ts;
      }
      origRAF(monitorTick);
    }
    origRAF(monitorTick);
    window.__ROZ_PERF__ = {
      getState() {
        const cutoff = Date.now() - 60000;
        while (stallTimestamps.length && stallTimestamps[0] < cutoff) stallTimestamps.shift();
        return { fps: currentFps, fpsCap, dprMode, stalls: stallTimestamps.length, gpuLost };
      },
      cycleFps() {
        fpsCap = fpsCap === 0 ? 30 : fpsCap === 30 ? 15 : fpsCap === 15 ? 10 : 0;
        try { localStorage.setItem(FPS_KEY, String(fpsCap)); } catch (_) {}
        applyRafHook();
      },
      cycleDpr() {
        dprMode = dprMode === "native" ? "1" : dprMode === "1" ? "0.75" : dprMode === "0.75" ? "0.5" : "native";
        try { localStorage.setItem(DPR_KEY, dprMode); } catch (_) {}
        try { window.dispatchEvent(new Event("resize")); } catch (_) {}
      },
      toggleProfile() {
        const isBot = fpsCap === 10 && dprMode === "0.5";
        fpsCap = isBot ? 0 : 10;
        dprMode = isBot ? "native" : "0.5";
        try {
          localStorage.setItem(FPS_KEY, String(fpsCap));
          localStorage.setItem(DPR_KEY, dprMode);
        } catch (_) {}
        applyRafHook();
        try { window.dispatchEvent(new Event("resize")); } catch (_) {}
      },
      toggleNoFs() {
        blockFs = !blockFs;
        try { localStorage.setItem(NOFS_KEY, blockFs ? "1" : "0"); } catch (_) {}
        if (blockFs) {
          try {
            if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
            else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
          } catch (_) {}
        }
      },
      isNoFs() { return blockFs; }
    };
  }
  installPerfHook();

  // Run in page world so game sees standalone PWA / Android mobile environment
  function applyStandaloneOverride(ua) {
    try {
      Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true });
    } catch (_) {}
    try {
      Object.defineProperty(window.navigator, "standalone", { get: () => true, configurable: true });
    } catch (_) {}
    try {
      Object.defineProperty(Navigator.prototype, "userAgent", { get: () => ua, configurable: true });
    } catch (_) {}
    try {
      Object.defineProperty(window.navigator, "userAgent", { get: () => ua, configurable: true });
    } catch (_) {}
    try {
      Object.defineProperty(Navigator.prototype, "platform", { get: () => "Linux armv8l", configurable: true });
    } catch (_) {}
    try {
      Object.defineProperty(window.navigator, "platform", { get: () => "Linux armv8l", configurable: true });
    } catch (_) {}
    try {
      const origMM = window.matchMedia ? window.matchMedia.bind(window) : null;
      if (origMM && !window.matchMedia.__rozPatched) {
        const patched = function(q) {
          const res = origMM(q);
          if (typeof q === "string" && /display-mode\s*:\s*(standalone|fullscreen)/i.test(q)) {
            return new Proxy(res, {
              get(target, prop) {
                if (prop === "matches") return true;
                const v = target[prop];
                return typeof v === "function" ? v.bind(target) : v;
              }
            });
          }
          return res;
        };
        patched.__rozPatched = true;
        window.matchMedia = patched;
      }
    } catch (_) {}
  }

  applyStandaloneOverride(ANDROID_UA);

  const START_TS = Date.now();
  const COLLAPSE_KEY = "roz_ipad_hud_collapsed";
  const POS_KEY = "roz_ipad_hud_pos";
  const WAKE_KEY = "roz_ipad_wake_lock";
  const DEFAULT_POS = { x: 10, y: 8 };

  let frames = 0;
  let lastFpsTime = performance.now();
  let currentFps = 0;
  let isLocked = false;
  let dimLevel = 0; // 0 = สว่าง (0%), 1 = มืด (78%), 2 = มืดสุด (90%)
  let viewMode = 0; // 0 = Full, 1 = Pill, 2 = Compact Strip
  let wakeLockOn = false;
  let wakeLockSentinel = null;
  let hudPos = { x: DEFAULT_POS.x, y: DEFAULT_POS.y };
  try {
    const sm = localStorage.getItem(COLLAPSE_KEY);
    if (sm === "1") viewMode = 1;
    else if (sm === "2") viewMode = 2;
    wakeLockOn = localStorage.getItem(WAKE_KEY) === "1";
    const sp = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if (sp && typeof sp.x === "number" && typeof sp.y === "number") hudPos = sp;
  } catch (_) {}

  async function syncWakeLock() {
    if (!("wakeLock" in navigator) || !navigator.wakeLock) return;
    try {
      if (wakeLockOn && !document.hidden) {
        if (!wakeLockSentinel) {
          wakeLockSentinel = await navigator.wakeLock.request("screen");
          wakeLockSentinel.addEventListener("release", () => { wakeLockSentinel = null; });
        }
      } else if (wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
    } catch (_) {}
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && wakeLockOn) syncWakeLock();
  });

  function tick() {
    frames++;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function fmtUptime(ms) {
    const totalMin = Math.floor(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  // Reliable iPad touch + mouse tap handler (works even when game canvas intercepts touchstart)
  function onTap(el, handler) {
    let lastTouch = 0;
    el.addEventListener("touchstart", (e) => {
      e.stopPropagation();
    }, { passive: true });
    el.addEventListener("touchend", (e) => {
      e.preventDefault();
      e.stopPropagation();
      lastTouch = Date.now();
      handler(e);
    }, { passive: false });
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      if (Date.now() - lastTouch < 400) return;
      handler(e);
    });
  }

  let hostEl, elUptime, elFps, elStall, elNet, elModeBtn, elFpsBtn, elDprBtn, elNoFsBtn, elWakeBtn, barEl, stripEl, pillEl, dimOverlayEl, lockOverlayEl, lockStatsEl, dimBtnEl, dimHudBtnEl, updBtnEl, elStripNet, elStripFps, elStripModeBtn, elStripDimBtn;

  function cmpVer(a, b) {
    const pa = String(a).split(".").map(Number);
    const pb = String(b).split(".").map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const na = pa[i] || 0, nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  function updatePerfButtons() {
    if (!window.__ROZ_PERF__) return;
    const st = window.__ROZ_PERF__.getState();
    if (elModeBtn) {
      const isBot = st.fpsCap === 10 && st.dprMode === "0.5";
      const isPlay = st.fpsCap === 0 && st.dprMode === "native";
      elModeBtn.textContent = isBot ? "🤖 บอท" : isPlay ? "⚔️ เล่นเอง" : "🎛️ เอง";
      elModeBtn.classList.toggle("btn-active", isBot);
      if (elStripModeBtn) {
        elStripModeBtn.textContent = isBot ? "🤖" : isPlay ? "⚔️" : "🎛️";
        elStripModeBtn.classList.toggle("btn-active", isBot);
      }
    }
    if (elFpsBtn) {
      elFpsBtn.textContent = st.fpsCap > 0 ? `⚡${st.fpsCap}` : "⚡Full";
      elFpsBtn.classList.toggle("btn-active", st.fpsCap > 0);
    }
    if (elDprBtn) {
      elDprBtn.textContent = st.dprMode === "native" ? "📉HD" : `📉${st.dprMode}x`;
      elDprBtn.classList.toggle("btn-active", st.dprMode !== "native");
    }
    if (elNoFsBtn && window.__ROZ_PERF__.isNoFs) {
      const nofs = window.__ROZ_PERF__.isNoFs();
      elNoFsBtn.textContent = nofs ? "🛡️ กันเด้ง" : "⛶ เต็มจอ";
      elNoFsBtn.classList.toggle("btn-active", nofs);
    }
  }

  function shieldEvents(el) {
    if (!el) return;
    const stop = (e) => { e.stopPropagation(); };
    ["touchstart", "touchmove", "touchend", "touchcancel", "pointerdown", "pointermove", "pointerup", "pointercancel", "mousedown", "mousemove", "mouseup", "click", "dblclick", "contextmenu"].forEach((ev) => {
      el.addEventListener(ev, stop, { passive: true });
    });
    el.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  }

  function applyWakeButton() {
    if (!elWakeBtn) return;
    elWakeBtn.textContent = wakeLockOn ? "🔆 ตื่น" : "🔆";
    elWakeBtn.classList.toggle("btn-active", wakeLockOn);
  }

  function applyHudPos(clamp) {
    if (!barEl || !stripEl || !pillEl) return;
    if (clamp) {
      const activeEl = viewMode === 1 ? pillEl : viewMode === 2 ? stripEl : barEl;
      const w = activeEl.offsetWidth || (viewMode === 1 ? 110 : viewMode === 2 ? 250 : 280);
      const h = activeEl.offsetHeight || (viewMode === 0 ? 110 : 36);
      const maxX = Math.max(4, (window.innerWidth || 768) - w - 4);
      const maxY = Math.max(4, (window.innerHeight || 1024) - h - 4);
      hudPos.x = Math.min(Math.max(4, hudPos.x), maxX);
      hudPos.y = Math.min(Math.max(4, hudPos.y), maxY);
    }
    const lx = Math.round(hudPos.x) + "px";
    const ly = Math.round(hudPos.y) + "px";
    barEl.style.left = lx; barEl.style.top = ly;
    stripEl.style.left = lx; stripEl.style.top = ly;
    pillEl.style.left = lx; pillEl.style.top = ly;
  }

  function resetHudPos() {
    hudPos = { x: DEFAULT_POS.x, y: DEFAULT_POS.y };
    try { localStorage.setItem(POS_KEY, JSON.stringify(hudPos)); } catch (_) {}
    applyHudPos(true);
  }

  function setViewMode(mode) {
    viewMode = mode;
    try { localStorage.setItem(COLLAPSE_KEY, String(mode)); } catch (_) {}
    applyCollapseState();
  }

  function makeDraggable(handleEl, onTapAction) {
    let dragging = false, moved = false, startX = 0, startY = 0, origX = 0, origY = 0;
    handleEl.addEventListener("touchstart", (e) => { e.stopPropagation(); }, { passive: true });
    handleEl.addEventListener("pointerdown", (e) => {
      if (handleEl !== pillEl && e.target && e.target.closest && e.target.closest("button")) return;
      e.stopPropagation();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = hudPos.x;
      origY = hudPos.y;
      try { handleEl.setPointerCapture(e.pointerId); } catch (_) {}
    });
    handleEl.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 6) moved = true;
      if (moved) {
        e.preventDefault();
        hudPos.x = origX + dx;
        hudPos.y = origY + dy;
        applyHudPos(true);
      }
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      try { handleEl.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) {
        try { localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(hudPos.x), y: Math.round(hudPos.y) })); } catch (_) {}
      } else if (onTapAction) {
        onTapAction(e);
      }
    };
    handleEl.addEventListener("pointerup", endDrag);
    handleEl.addEventListener("pointercancel", endDrag);
  }

  function applyCollapseState() {
    if (!barEl || !stripEl || !pillEl) return;
    if (isLocked) {
      barEl.style.display = "none";
      stripEl.style.display = "none";
      pillEl.style.display = "none";
      return;
    }
    barEl.style.display = viewMode === 0 ? "flex" : "none";
    stripEl.style.display = viewMode === 2 ? "flex" : "none";
    pillEl.style.display = viewMode === 1 ? "flex" : "none";
    applyHudPos(true);
  }

  function applyDimState() {
    if (dimOverlayEl) {
      if (dimLevel === 0) {
        dimOverlayEl.style.display = "none";
      } else {
        dimOverlayEl.style.display = "block";
        dimOverlayEl.style.background = dimLevel === 2 ? "rgba(0, 0, 0, 0.90)" : "rgba(0, 0, 0, 0.78)";
      }
    }
    const label = dimLevel === 0 ? "☀️ สว่าง" : dimLevel === 1 ? "🌙 มืด" : "🌑 มืดสุด";
    const active = dimLevel > 0;
    if (dimBtnEl) {
      dimBtnEl.textContent = label;
      dimBtnEl.classList.toggle("btn-active", active);
    }
    if (dimHudBtnEl) {
      dimHudBtnEl.textContent = dimLevel === 0 ? "🌙 หรี่จอ" : label;
      dimHudBtnEl.classList.toggle("btn-active", active);
    }
    if (elStripDimBtn) {
      elStripDimBtn.textContent = dimLevel === 0 ? "🌙" : dimLevel === 1 ? "🌙" : "🌑";
      elStripDimBtn.classList.toggle("btn-active", active);
    }
  }

  function cycleDim() {
    dimLevel = (dimLevel + 1) % 3;
    applyDimState();
  }

  function applyLockState() {
    if (!lockOverlayEl) return;
    lockOverlayEl.style.display = isLocked ? "flex" : "none";
    applyDimState();
    applyCollapseState();
  }

  function ensureHostMounted() {
    if (!hostEl) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const target = fsEl || document.body || document.documentElement;
    if (target && hostEl.parentNode !== target) {
      target.appendChild(hostEl);
    }
  }

  function mountHud() {
    if (document.getElementById("roz-ipad-hud-host")) return;
    hostEl = document.createElement("div");
    hostEl.id = "roz-ipad-hud-host";
    hostEl.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;pointer-events:none;";
    const shadow = hostEl.attachShadow({ mode: "open" });

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
        .bar {
          pointer-events: auto;
          touch-action: manipulation;
          position: fixed;
          top: 8px;
          left: 10px;
          z-index: 3;
          max-width: min(320px, 48vw);
          padding: 6px 8px;
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.65);
          border-radius: 10px;
          color: #f2f2f7;
          font-size: 12px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          box-shadow: 0 3px 14px rgba(0, 0, 0, 0.45);
        }
        .row { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; width: 100%; }
        .row-head { justify-content: space-between; touch-action: none; cursor: move; }
        .group { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
        .dim-overlay {
          pointer-events: none;
          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100vh;
          display: none;
          z-index: 1;
        }
        .badge {
          font-weight: 700;
          color: #ffd866;
          padding: 2px 8px;
          border-radius: 5px;
          background: rgba(245, 100, 32, 0.3);
          border: 1px solid rgba(245, 130, 48, 0.55);
        }
        .stat { color: #d1d1d6; font-variant-numeric: tabular-nums; }
        .ok { color: #52e07a; }
        .warn { color: #ffd15c; }
        .bad { color: #ff5c5c; font-weight: 700; }
        .btn {
          pointer-events: auto;
          touch-action: manipulation;
          background: rgba(255, 255, 255, 0.12);
          color: #fff;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 7px;
          height: 28px;
          min-width: 32px;
          padding: 0 9px;
          font-size: 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
        }
        .btn:active { background: rgba(255, 255, 255, 0.3); }
        .btn-hard { border-color: rgba(255, 160, 64, 0.6); color: #ffd299; }
        .btn-lock { border-color: rgba(90, 210, 120, 0.65); color: #9cf5b2; }
        .btn-active { border-color: rgba(82, 224, 122, 0.8); background: rgba(82, 224, 122, 0.22); color: #9cf5b2; }
        .btn-upd { border-color: rgba(255, 209, 92, 0.85); background: rgba(255, 209, 92, 0.18); color: #ffe082; }
        .strip {
          pointer-events: auto;
          touch-action: none;
          cursor: move;
          position: fixed;
          top: 8px;
          left: 10px;
          z-index: 3;
          height: 34px;
          padding: 0 7px;
          border-radius: 17px;
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.7);
          color: #f2f2f7;
          font-size: 12px;
          display: none;
          align-items: center;
          gap: 6px;
          box-shadow: 0 2px 12px rgba(0, 0, 0, 0.45);
          white-space: nowrap;
        }
        .sbtn { height: 26px; min-width: 26px; padding: 0 7px; font-size: 12px; }
        .pill {
          pointer-events: auto;
          touch-action: none;
          cursor: move;
          position: fixed;
          top: 8px;
          left: 10px;
          z-index: 3;
          height: 34px;
          padding: 0 14px;
          border-radius: 17px;
          background: rgba(18, 18, 22, 0.92);
          border: 1.5px solid rgba(245, 130, 48, 0.8);
          color: #ffd866;
          font-size: 13px;
          font-weight: 700;
          display: none;
          align-items: center;
          box-shadow: 0 2px 10px rgba(0,0,0,0.4);
        }
        .lock-overlay {
          pointer-events: auto;
          touch-action: none;
          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100vh;
          display: none;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          padding-top: 18px;
          background: rgba(0, 0, 0, 0.14);
          z-index: 2;
        }
        .lock-card {
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.7);
          border-radius: 12px;
          padding: 10px 14px;
          color: #f2f2f7;
          font-size: 13px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          box-shadow: 0 4px 18px rgba(0,0,0,0.45);
        }
        .lock-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .unlock-btn {
          pointer-events: auto;
          touch-action: none;
          position: relative;
          overflow: hidden;
          background: rgba(245, 100, 32, 0.25);
          border: 1px solid rgba(245, 130, 48, 0.85);
          color: #fff;
          border-radius: 8px;
          height: 36px;
          padding: 0 16px;
          font-size: 13px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .unlock-fill {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          width: 0%;
          background: rgba(82, 224, 122, 0.55);
          pointer-events: none;
        }
        .unlock-text { position: relative; z-index: 1; }
      </style>
      <div class="dim-overlay" id="dim-overlay"></div>
      <div class="bar" id="bar">
        <div class="row row-head">
          <div class="group">
            <span class="badge">📱 ROZ ${VERSION}</span>
            <span class="stat" id="net">🟢</span>
            <span class="stat" id="uptime">⏱ 0m</span>
            <span class="stat" id="fps">-- FPS</span>
            <span class="stat" id="stall" title="กระตุกใน 1 นาที">⚡0</span>
          </div>
          <div class="group">
            <button class="btn" id="btn-reset-pos" title="รีเซ็ตตำแหน่ง HUD กลับมุมซ้ายบน" style="height:26px;min-width:26px;padding:0 5px;">📌</button>
            <button class="btn" id="btn-strip" title="ย่อเป็นแถบเดียว" style="height:26px;min-width:26px;padding:0 5px;">◫</button>
            <button class="btn" id="btn-hide" title="พับเหลือป้ายเล็ก" style="height:26px;min-width:26px;padding:0 7px;">−</button>
          </div>
        </div>
        <div class="row">
          <button class="btn" id="btn-mode" title="สลับโหมด ⚔️ เล่นเอง ↔ 🤖 บอท">⚔️ เล่นเอง</button>
          <button class="btn" id="btn-fps" title="จำกัด FPS โหมดบอท">⚡Full</button>
          <button class="btn" id="btn-dpr" title="ลดความละเอียด WebGL">📉HD</button>
          <button class="btn" id="btn-nofs" title="กัน Safari เข้า Fullscreen (แก้เด้งเตือนคีย์บอร์ด)">🛡️ กันเด้ง</button>
        </div>
        <div class="row">
          <button class="btn" id="btn-dim-hud" title="หรี่จอ 3 ระดับ (สว่าง / มืด / มืดสุด)">🌙 หรี่จอ</button>
          <button class="btn btn-lock" id="btn-lock">🔒 ล็อก</button>
          <button class="btn" id="btn-wake" title="กันจอดับเอง (Wake Lock)">🔆</button>
          <button class="btn" id="btn-reload">🔄</button>
          <button class="btn btn-hard" id="btn-hard">🧹</button>
          <button class="btn" id="btn-upd" title="เช็กอัปเดตจาก GitHub">⬆️</button>
        </div>
      </div>
      <div class="strip" id="strip">
        <span class="stat" id="strip-net">🟢</span>
        <span class="stat" id="strip-fps">-- FPS</span>
        <button class="btn sbtn" id="strip-mode" title="สลับโหมด">⚔️</button>
        <button class="btn sbtn" id="strip-dim" title="หรี่จอ 3 ระดับ">🌙</button>
        <button class="btn sbtn btn-lock" id="strip-lock" title="ล็อกจอ">🔒</button>
        <button class="btn sbtn" id="strip-expand" title="กางเต็ม">+</button>
        <button class="btn sbtn" id="strip-pill" title="พับเหลือป้าย">−</button>
      </div>
      <button class="pill" id="pill">📱 ROZ ${VERSION}</button>
      <div class="lock-overlay" id="lock-overlay">
        <div class="lock-card">
          <div class="stat" id="lock-stats">🔒 ล็อกจออยู่ | ⏱ 0m | -- FPS</div>
          <div class="lock-row">
            <button class="unlock-btn" id="btn-unlock">
              <div class="unlock-fill" id="unlock-fill"></div>
              <span class="unlock-text">🔓 กดค้าง 1.5 วิ เพื่อปลดล็อก</span>
            </button>
            <button class="btn" id="btn-dim">🌙 หรี่จอ</button>
          </div>
        </div>
      </div>
    `;

    ensureHostMounted();
    document.addEventListener("fullscreenchange", ensureHostMounted);
    document.addEventListener("webkitfullscreenchange", ensureHostMounted);

    barEl = shadow.getElementById("bar");
    stripEl = shadow.getElementById("strip");
    pillEl = shadow.getElementById("pill");
    shieldEvents(barEl);
    shieldEvents(stripEl);
    shieldEvents(pillEl);
    dimOverlayEl = shadow.getElementById("dim-overlay");
    lockOverlayEl = shadow.getElementById("lock-overlay");
    lockStatsEl = shadow.getElementById("lock-stats");
    dimBtnEl = shadow.getElementById("btn-dim");
    dimHudBtnEl = shadow.getElementById("btn-dim-hud");
    elUptime = shadow.getElementById("uptime");
    elFps = shadow.getElementById("fps");
    elStall = shadow.getElementById("stall");
    elNet = shadow.getElementById("net");
    elModeBtn = shadow.getElementById("btn-mode");
    elFpsBtn = shadow.getElementById("btn-fps");
    elDprBtn = shadow.getElementById("btn-dpr");
    elNoFsBtn = shadow.getElementById("btn-nofs");
    elWakeBtn = shadow.getElementById("btn-wake");
    updBtnEl = shadow.getElementById("btn-upd");
    elStripNet = shadow.getElementById("strip-net");
    elStripFps = shadow.getElementById("strip-fps");
    elStripModeBtn = shadow.getElementById("strip-mode");
    elStripDimBtn = shadow.getElementById("strip-dim");

    onTap(elModeBtn, () => { if (window.__ROZ_PERF__) { window.__ROZ_PERF__.toggleProfile(); updatePerfButtons(); } });
    onTap(elStripModeBtn, () => { if (window.__ROZ_PERF__) { window.__ROZ_PERF__.toggleProfile(); updatePerfButtons(); } });
    onTap(elFpsBtn, () => { if (window.__ROZ_PERF__) { window.__ROZ_PERF__.cycleFps(); updatePerfButtons(); } });
    onTap(elDprBtn, () => { if (window.__ROZ_PERF__) { window.__ROZ_PERF__.cycleDpr(); updatePerfButtons(); } });
    onTap(elNoFsBtn, () => { if (window.__ROZ_PERF__) { window.__ROZ_PERF__.toggleNoFs(); updatePerfButtons(); } });
    onTap(elWakeBtn, () => {
      wakeLockOn = !wakeLockOn;
      try { localStorage.setItem(WAKE_KEY, wakeLockOn ? "1" : "0"); } catch (_) {}
      applyWakeButton();
      syncWakeLock();
    });
    onTap(shadow.getElementById("strip-dim"), cycleDim);
    onTap(shadow.getElementById("strip-lock"), () => { isLocked = true; applyLockState(); });
    onTap(shadow.getElementById("strip-expand"), () => setViewMode(0));
    onTap(shadow.getElementById("strip-pill"), () => setViewMode(1));
    onTap(shadow.getElementById("btn-reset-pos"), resetHudPos);
    onTap(shadow.getElementById("btn-strip"), () => setViewMode(2));
    applyWakeButton();
    syncWakeLock();
    updatePerfButtons();

    const blockEvt = (e) => {
      if (e.target === lockOverlayEl) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    ["touchstart", "touchmove", "touchend", "pointerdown", "mousedown", "click"].forEach((ev) => {
      lockOverlayEl.addEventListener(ev, blockEvt, { passive: false });
    });

    onTap(shadow.getElementById("btn-lock"), () => {
      isLocked = true;
      applyLockState();
    });

    onTap(dimBtnEl, cycleDim);
    onTap(dimHudBtnEl, cycleDim);

    const unlockBtn = shadow.getElementById("btn-unlock");
    const unlockFill = shadow.getElementById("unlock-fill");
    let holdTimer = null;
    let holdAnim = null;
    let holdStart = 0;
    const HOLD_MS = 1500;

    function cancelHold() {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (holdAnim) { cancelAnimationFrame(holdAnim); holdAnim = null; }
      unlockFill.style.width = "0%";
    }

    function startHold(e) {
      e.preventDefault();
      e.stopPropagation();
      if (holdTimer) return;
      holdStart = performance.now();
      const step = () => {
        const pct = Math.min(100, ((performance.now() - holdStart) / HOLD_MS) * 100);
        unlockFill.style.width = pct + "%";
        if (pct < 100 && holdTimer) {
          holdAnim = requestAnimationFrame(step);
        }
      };
      holdTimer = setTimeout(() => {
        cancelHold();
        isLocked = false;
        applyLockState();
      }, HOLD_MS);
      holdAnim = requestAnimationFrame(step);
    }

    unlockBtn.addEventListener("touchstart", startHold, { passive: false });
    unlockBtn.addEventListener("touchend", cancelHold);
    unlockBtn.addEventListener("touchcancel", cancelHold);
    unlockBtn.addEventListener("pointerdown", startHold);
    unlockBtn.addEventListener("pointerup", cancelHold);
    unlockBtn.addEventListener("pointercancel", cancelHold);
    unlockBtn.addEventListener("pointerleave", cancelHold);

    onTap(shadow.getElementById("btn-reload"), () => {
      location.reload();
    });

    onTap(shadow.getElementById("btn-hard"), () => {
      const u = new URL(location.href);
      u.searchParams.set("_r", Date.now().toString());
      location.replace(u.toString());
    });

    let latestVerFound = "";
    async function checkForUpdate(manual) {
      if (manual && latestVerFound) {
        window.open(RAW_URL, "_blank");
        return;
      }
      if (manual && updBtnEl) updBtnEl.textContent = "⏳";
      try {
        const res = await fetch(RAW_URL + "?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) throw new Error("http");
        const txt = await res.text();
        const m = txt.match(/@version\s+([0-9.]+)/);
        const latest = m ? m[1] : VER_NUM;
        if (cmpVer(latest, VER_NUM) > 0) {
          latestVerFound = latest;
          if (updBtnEl) {
            updBtnEl.textContent = `🆕 v${latest}`;
            updBtnEl.classList.add("btn-upd");
          }
          if (manual) window.open(RAW_URL, "_blank");
        } else if (manual && updBtnEl) {
          updBtnEl.textContent = "✅ ล่าสุด";
          setTimeout(() => { if (updBtnEl && !latestVerFound) updBtnEl.textContent = "⬆️"; }, 2000);
        }
      } catch (_) {
        if (manual) {
          if (updBtnEl) updBtnEl.textContent = "⬆️";
          window.open(RAW_URL, "_blank");
        }
      }
    }
    onTap(updBtnEl, () => checkForUpdate(true));
    try {
      const lastUpdCheck = parseInt(localStorage.getItem("roz_ipad_upd_ts") || "0", 10);
      if (Date.now() - lastUpdCheck > 3600000) {
        localStorage.setItem("roz_ipad_upd_ts", String(Date.now()));
        checkForUpdate(false);
      }
    } catch (_) {}

    onTap(shadow.getElementById("btn-hide"), () => setViewMode(1));

    makeDraggable(shadow.querySelector(".row-head"), null);
    makeDraggable(stripEl, null);
    makeDraggable(pillEl, () => setViewMode(0));
    window.addEventListener("resize", () => applyHudPos(true));

    applyLockState();
  }

  function updateMetrics() {
    ensureHostMounted();
    const now = performance.now();
    const dt = (now - lastFpsTime) / 1000;
    if (dt >= 0.5) {
      currentFps = Math.round(frames / dt);
      frames = 0;
      lastFpsTime = now;
    }

    const st = window.__ROZ_PERF__ ? window.__ROZ_PERF__.getState() : { fps: currentFps, fpsCap: 0, stalls: 0, gpuLost: false };
    const displayFps = st.fps > 0 ? st.fps : currentFps;
    const up = fmtUptime(Date.now() - START_TS);
    const online = navigator.onLine;
    const cap = st.fpsCap || 0;
    const stalls = st.stalls || 0;
    const gpuLost = !!st.gpuLost;

    if (elUptime) elUptime.textContent = `⏱ ${up}`;
    if (elNet) elNet.textContent = online ? "🟢" : "🔴";
    if (elStripNet) elStripNet.textContent = online ? "🟢" : "🔴";
    if (elFps) {
      elFps.textContent = `${displayFps} FPS`;
      const warnLow = cap > 0 ? Math.max(6, Math.floor(cap * 0.7)) : 30;
      const badLow = cap > 0 ? Math.max(3, Math.floor(cap * 0.4)) : 15;
      const cls = "stat " + (displayFps < badLow ? "bad" : displayFps < warnLow ? "warn" : "ok");
      elFps.className = cls;
      if (elStripFps) {
        elStripFps.textContent = `${displayFps} FPS`;
        elStripFps.className = cls;
      }
    }
    if (elStall) {
      if (gpuLost) {
        elStall.textContent = "⚠️GPU";
        elStall.className = "stat bad";
      } else {
        elStall.textContent = `⚡${stalls}`;
        elStall.className = "stat " + (stalls >= 5 ? "bad" : stalls >= 1 ? "warn" : "ok");
      }
    }
    if (lockStatsEl) {
      const stallTxt = gpuLost ? "⚠️GPU" : `⚡${stalls}`;
      lockStatsEl.textContent = `🔒 ล็อกจออยู่ | ${online ? "🟢" : "🔴"} ⏱ ${up} | ${displayFps} FPS | ${stallTxt}`;
    }
  }

  let rebootTried = false;
  async function tryRebootInStandalone() {
    if (rebootTried || window.__rozRewritten) return;
    const text = document.body ? document.body.textContent || "" : "";
    if (!text.includes("ติดตั้ง Rozclub ลงหน้าจอก่อนเล่น")) return;
    rebootTried = true;
    try {
      const resp = await fetch(location.href, { credentials: "same-origin", cache: "no-store" });
      if (!resp.ok) return;
      let html = await resp.text();
      if (!html || html.length < 100) return;
      const bootScript = `<script>window.__rozRewritten=true;(${applyStandaloneOverride.toString()})(${JSON.stringify(ANDROID_UA)});(${installPerfHook.toString()})();<\/script>`;
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (m) => m + bootScript);
      } else {
        html = bootScript + html;
      }
      document.open();
      document.write(html);
      document.close();
      setTimeout(() => {
        hostEl = null;
        mountHud();
        updateMetrics();
      }, 300);
    } catch (_) {}
  }

  function init() {
    mountHud();
    tryRebootInStandalone();
    const obs = new MutationObserver(() => {
      tryRebootInStandalone();
    });
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
    updateMetrics();
    setInterval(() => {
      if (!document.getElementById("roz-ipad-hud-host")) {
        hostEl = null;
        mountHud();
      }
      updateMetrics();
    }, 2000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
