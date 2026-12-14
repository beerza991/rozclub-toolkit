// ==UserScript==
// @name         ROZ Bot HUD (iPad)
// @namespace    com.local.rozclub.hud.ipad
// @version      1.8
// @description  Mini HUD bar + Touch Lock for ROZ Club on iPad Safari
// @match        *://*.rozclub.com/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// ==/UserScript==

(() => {
  if (window.top !== window.self) return;

  const VERSION = "v1.8";
  const ANDROID_UA = "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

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

  let frames = 0;
  let lastFpsTime = performance.now();
  let currentFps = 0;
  let isLocked = false;
  let isDimmed = false;
  let collapsed = false;
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) === "1"; } catch (_) {}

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

  let hostEl, elUptime, elFps, elNet, barEl, pillEl, lockOverlayEl, lockStatsEl, dimBtnEl;

  function applyCollapseState() {
    if (!barEl || !pillEl) return;
    if (isLocked) {
      barEl.style.display = "none";
      pillEl.style.display = "none";
      return;
    }
    barEl.style.display = collapsed ? "none" : "flex";
    pillEl.style.display = collapsed ? "flex" : "none";
  }

  function applyLockState() {
    if (!lockOverlayEl) return;
    lockOverlayEl.style.display = isLocked ? "flex" : "none";
    lockOverlayEl.style.background = isDimmed ? "rgba(0, 0, 0, 0.78)" : "rgba(0, 0, 0, 0.18)";
    if (dimBtnEl) {
      dimBtnEl.textContent = isDimmed ? "☀️ สว่าง" : "🌙 หรี่จอ";
    }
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
          min-height: 34px;
          padding: 4px 10px;
          background: rgba(18, 18, 22, 0.92);
          border-bottom: 1px solid rgba(245, 130, 48, 0.5);
          color: #f2f2f7;
          font-size: 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .group { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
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
        .pill {
          pointer-events: auto;
          touch-action: manipulation;
          position: fixed;
          top: 8px;
          right: 10px;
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
          background: rgba(0, 0, 0, 0.18);
          z-index: 2147483647;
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
      <div class="bar" id="bar">
        <div class="group">
          <span class="badge">📱 ROZ ${VERSION}</span>
          <span class="stat" id="net">🟢</span>
          <span class="stat" id="uptime">⏱ 0m</span>
          <span class="stat" id="fps">-- FPS</span>
        </div>
        <div class="group">
          <button class="btn btn-lock" id="btn-lock">🔒 ล็อก</button>
          <button class="btn" id="btn-reload">🔄 รีเฟรช</button>
          <button class="btn btn-hard" id="btn-hard">🧹 Hard</button>
          <button class="btn" id="btn-hide">−</button>
        </div>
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
    pillEl = shadow.getElementById("pill");
    lockOverlayEl = shadow.getElementById("lock-overlay");
    lockStatsEl = shadow.getElementById("lock-stats");
    dimBtnEl = shadow.getElementById("btn-dim");
    elUptime = shadow.getElementById("uptime");
    elFps = shadow.getElementById("fps");
    elNet = shadow.getElementById("net");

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

    onTap(dimBtnEl, () => {
      isDimmed = !isDimmed;
      applyLockState();
    });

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
        isDimmed = false;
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

    onTap(shadow.getElementById("btn-hide"), () => {
      collapsed = true;
      try { localStorage.setItem(COLLAPSE_KEY, "1"); } catch (_) {}
      applyCollapseState();
    });

    onTap(pillEl, () => {
      collapsed = false;
      try { localStorage.setItem(COLLAPSE_KEY, "0"); } catch (_) {}
      applyCollapseState();
    });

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

    const up = fmtUptime(Date.now() - START_TS);
    const online = navigator.onLine;

    if (elUptime) elUptime.textContent = `⏱ ${up}`;
    if (elNet) elNet.textContent = online ? "🟢" : "🔴";
    if (elFps) {
      elFps.textContent = `${currentFps} FPS`;
      elFps.className = "stat " + (currentFps < 15 ? "bad" : currentFps < 30 ? "warn" : "ok");
    }
    if (lockStatsEl) {
      lockStatsEl.textContent = `🔒 ล็อกจออยู่ | ${online ? "🟢" : "🔴"} ⏱ ${up} | ${currentFps} FPS`;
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
      const bootScript = `<script>window.__rozRewritten=true;(${applyStandaloneOverride.toString()})(${JSON.stringify(ANDROID_UA)});<\/script>`;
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
