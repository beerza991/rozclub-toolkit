(() => {
  if (window.top !== window.self) return;

  const START_TS = Date.now();
  const COLLAPSE_KEY = "roz_mobile_hud_collapsed";
  const POS_KEY = "roz_mobile_hud_pos";
  const WAKE_KEY = "roz_mobile_wake_lock";
  const DEFAULT_POS = { x: 6, y: 6 };

  let frames = 0;
  let lastFpsTime = performance.now();
  let currentFps = 0;
  let isMuted = false;
  let isLocked = false;
  let dimLevel = 0; // 0 = สว่าง (0%), 1 = มืด (78%), 2 = มืดสุด (90%)
  let viewMode = 0; // 0 = Full, 1 = Pill, 2 = Compact Strip
  let wakeLockOn = false;
  let wakeLockSentinel = null;
  let hudPos = { x: DEFAULT_POS.x, y: DEFAULT_POS.y };
  let perfState = { fps: null, fpsCap: 0, dprMode: "native", nativeDpr: 1, stalls: 0, gpuLost: false };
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

  window.addEventListener("roz-perf-state", (e) => {
    if (e && e.detail) {
      perfState = e.detail;
      updatePerfButtons();
    }
  });

  function sendPerfCmd(type) {
    window.dispatchEvent(new CustomEvent("roz-perf-cmd", { detail: { type } }));
  }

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

  function getRamMB() {
    if (performance && performance.memory && performance.memory.usedJSHeapSize) {
      return Math.round(performance.memory.usedJSHeapSize / 1048576);
    }
    return null;
  }

  // Reliable mobile tap handler that works even when game canvas intercepts touchstart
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

  let hostEl, elUptime, elFps, elStall, elRam, elNet, elMuteBtn, elModeBtn, elFpsBtn, elDprBtn, elWakeBtn, barEl, stripEl, pillEl, dimOverlayEl, lockOverlayEl, lockStatsEl, dimBtnEl, dimHudBtnEl, elStripNet, elStripFps, elStripModeBtn, elStripDimBtn;

  function updatePerfButtons() {
    const cap = perfState.fpsCap || 0;
    const dpr = perfState.dprMode || "native";
    if (elModeBtn) {
      const isBot = cap === 10 && dpr === "0.5";
      const isPlay = cap === 0 && dpr === "native";
      elModeBtn.textContent = isBot ? "🤖บอท" : isPlay ? "⚔️เล่นเอง" : "🎛️เอง";
      elModeBtn.classList.toggle("btn-active", isBot);
      if (elStripModeBtn) {
        elStripModeBtn.textContent = isBot ? "🤖" : isPlay ? "⚔️" : "🎛️";
        elStripModeBtn.classList.toggle("btn-active", isBot);
      }
    }
    if (elFpsBtn) {
      elFpsBtn.textContent = cap > 0 ? `⚡${cap}` : "⚡Full";
      elFpsBtn.classList.toggle("btn-active", cap > 0);
    }
    if (elDprBtn) {
      elDprBtn.textContent = dpr === "native" ? "📉HD" : `📉${dpr}x`;
      elDprBtn.classList.toggle("btn-active", dpr !== "native");
    }
  }

  function updateMuteIcon() {
    if (!elMuteBtn) return;
    elMuteBtn.textContent = isMuted ? "🔇" : "🔊";
    elMuteBtn.style.opacity = isMuted ? "0.65" : "1";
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
      const w = activeEl.offsetWidth || (viewMode === 1 ? 96 : viewMode === 2 ? 230 : 260);
      const h = activeEl.offsetHeight || (viewMode === 0 ? 100 : 34);
      const maxX = Math.max(4, (window.innerWidth || 360) - w - 4);
      const maxY = Math.max(4, (window.innerHeight || 640) - h - 4);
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
    const target = document.fullscreenElement || document.body || document.documentElement;
    if (target && hostEl.parentNode !== target) {
      target.appendChild(hostEl);
    }
  }

  function mountHud() {
    if (document.getElementById("roz-mobile-hud-host")) return;
    hostEl = document.createElement("div");
    hostEl.id = "roz-mobile-hud-host";
    hostEl.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;pointer-events:none;";
    const shadow = hostEl.attachShadow({ mode: "open" });

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: -apple-system, Roboto, sans-serif; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
        .bar {
          pointer-events: auto;
          touch-action: manipulation;
          position: fixed;
          top: 6px;
          left: 6px;
          z-index: 3;
          max-width: min(300px, 48vw);
          padding: 5px 6px;
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.65);
          border-radius: 10px;
          color: #f2f2f7;
          font-size: 11px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          box-shadow: 0 3px 12px rgba(0, 0, 0, 0.45);
        }
        .row { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; width: 100%; }
        .row-head { justify-content: space-between; touch-action: none; cursor: move; }
        .group { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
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
          padding: 2px 6px;
          border-radius: 4px;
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
          border-radius: 6px;
          height: 28px;
          min-width: 30px;
          padding: 0 8px;
          font-size: 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 3px;
        }
        .btn:active { background: rgba(255, 255, 255, 0.3); }
        .btn-hard { border-color: rgba(255, 160, 64, 0.6); color: #ffd299; }
        .btn-lock { border-color: rgba(90, 210, 120, 0.65); color: #9cf5b2; }
        .btn-active { border-color: rgba(82, 224, 122, 0.8); background: rgba(82, 224, 122, 0.22); color: #9cf5b2; }
        .btn-upd { border-color: rgba(255, 209, 92, 0.85); background: rgba(255, 209, 92, 0.2); color: #ffe082; display: none; }
        .strip {
          pointer-events: auto;
          touch-action: none;
          cursor: move;
          position: fixed;
          top: 6px;
          left: 6px;
          z-index: 3;
          height: 32px;
          padding: 0 6px;
          border-radius: 16px;
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.7);
          color: #f2f2f7;
          font-size: 11px;
          display: none;
          align-items: center;
          gap: 5px;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
          white-space: nowrap;
        }
        .sbtn { height: 24px; min-width: 24px; padding: 0 6px; font-size: 11px; }
        .pill {
          pointer-events: auto;
          touch-action: none;
          cursor: move;
          position: fixed;
          top: 6px;
          left: 6px;
          z-index: 3;
          height: 32px;
          padding: 0 12px;
          border-radius: 16px;
          background: rgba(18, 18, 22, 0.92);
          border: 1.5px solid rgba(245, 130, 48, 0.8);
          color: #ffd866;
          font-size: 12px;
          font-weight: 700;
          display: none;
          align-items: center;
          box-shadow: 0 2px 8px rgba(0,0,0,0.4);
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
          padding-top: 14px;
          background: rgba(0, 0, 0, 0.14);
          z-index: 2;
        }
        .lock-card {
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.7);
          border-radius: 12px;
          padding: 8px 12px;
          color: #f2f2f7;
          font-size: 12px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          box-shadow: 0 4px 16px rgba(0,0,0,0.45);
        }
        .lock-row {
          display: flex;
          align-items: center;
          gap: 8px;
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
          height: 34px;
          padding: 0 14px;
          font-size: 12px;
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
            <span class="badge">📱 ROZ</span>
            <span class="stat" id="net">🟢</span>
            <span class="stat" id="uptime">⏱ 0m</span>
            <span class="stat" id="fps">-- FPS</span>
            <span class="stat" id="stall" title="กระตุกใน 1 นาที">⚡0</span>
            <span class="stat" id="ram">-- MB</span>
          </div>
          <div class="group">
            <button class="btn" id="btn-reset-pos" title="รีเซ็ตตำแหน่ง HUD กลับมุมซ้ายบน" style="height:24px;min-width:24px;padding:0 5px;">📌</button>
            <button class="btn" id="btn-strip" title="ย่อเป็นแถบเดียว" style="height:24px;min-width:24px;padding:0 5px;">◫</button>
            <button class="btn" id="btn-hide" title="พับเหลือป้ายเล็ก" style="height:24px;min-width:24px;padding:0 6px;">−</button>
          </div>
        </div>
        <div class="row">
          <button class="btn" id="btn-mode" title="สลับโหมด ⚔️ เล่นเอง ↔ 🤖 บอท">⚔️เล่นเอง</button>
          <button class="btn" id="btn-fps" title="จำกัด FPS โหมดบอท">⚡Full</button>
          <button class="btn" id="btn-dpr" title="ลดความละเอียด WebGL">📉HD</button>
        </div>
        <div class="row">
          <button class="btn" id="btn-dim-hud" title="หรี่จอ 3 ระดับ (สว่าง / มืด / มืดสุด)">🌙 หรี่จอ</button>
          <button class="btn btn-lock" id="btn-lock">🔒 ล็อก</button>
          <button class="btn" id="btn-wake" title="กันจอดับเอง (Wake Lock)">🔆</button>
          <button class="btn" id="btn-reload">🔄</button>
          <button class="btn btn-hard" id="btn-hard">🧹</button>
          <button class="btn" id="btn-mute">🔊</button>
          <button class="btn btn-upd" id="btn-upd" title="มีเวอร์ชันใหม่บน GitHub กดเพื่อโหลด .zip">🆕</button>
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
      <button class="pill" id="pill">📱 ROZ</button>
      <div class="lock-overlay" id="lock-overlay">
        <div class="lock-card">
          <div class="stat" id="lock-stats">🔒 ล็อกจออยู่ | ⏱ 0m | -- FPS | -- MB</div>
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
    elRam = shadow.getElementById("ram");
    elNet = shadow.getElementById("net");
    elMuteBtn = shadow.getElementById("btn-mute");
    elModeBtn = shadow.getElementById("btn-mode");
    elFpsBtn = shadow.getElementById("btn-fps");
    elDprBtn = shadow.getElementById("btn-dpr");
    elWakeBtn = shadow.getElementById("btn-wake");
    elStripNet = shadow.getElementById("strip-net");
    elStripFps = shadow.getElementById("strip-fps");
    elStripModeBtn = shadow.getElementById("strip-mode");
    elStripDimBtn = shadow.getElementById("strip-dim");

    onTap(elModeBtn, () => sendPerfCmd("TOGGLE_PROFILE"));
    onTap(elStripModeBtn, () => sendPerfCmd("TOGGLE_PROFILE"));
    onTap(elFpsBtn, () => sendPerfCmd("CYCLE_FPS"));
    onTap(elDprBtn, () => sendPerfCmd("CYCLE_DPR"));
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
    sendPerfCmd("GET_STATE");

    // Block all touch/pointer events on lock overlay background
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

    // Hold 1.5s to unlock (works with both touch and pointer events)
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
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: "RELOAD" });
      } else {
        location.reload();
      }
    });
    onTap(shadow.getElementById("btn-hard"), () => {
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: "HARD_RELOAD" });
      } else {
        const u = new URL(location.href);
        u.searchParams.set("_r", Date.now().toString());
        location.replace(u.toString());
      }
    });
    onTap(elMuteBtn, () => {
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: "TOGGLE_MUTE" }, (res) => {
          if (res && typeof res.muted === "boolean") {
            isMuted = res.muted;
            updateMuteIcon();
          }
        });
      }
    });
    onTap(shadow.getElementById("btn-hide"), () => setViewMode(1));
    makeDraggable(shadow.querySelector(".row-head"), null);
    makeDraggable(stripEl, null);
    makeDraggable(pillEl, () => setViewMode(0));
    window.addEventListener("resize", () => applyHudPos(true));

    const updBtn = shadow.getElementById("btn-upd");
    onTap(updBtn, () => {
      window.open("https://raw.githubusercontent.com/beerza991/rozclub-toolkit/main/android/ROZ-Bot-HUD-Android.zip", "_blank");
    });

    const UPD_TS_KEY = "roz_upd_check_ts";
    const UPD_VER_KEY = "roz_upd_latest";
    const showUpdateIfAny = (ver) => {
      if (ver && updBtn) {
        updBtn.textContent = `🆕 v${ver}`;
        updBtn.style.display = "inline-flex";
      }
    };
    try {
      const lastCheck = parseInt(localStorage.getItem(UPD_TS_KEY) || "0", 10);
      const cachedVer = localStorage.getItem(UPD_VER_KEY) || "";
      if (cachedVer) showUpdateIfAny(cachedVer);
      if (Date.now() - lastCheck > 3600000 && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: "CHECK_UPDATE" }, (res) => {
          try {
            localStorage.setItem(UPD_TS_KEY, String(Date.now()));
            if (res && res.hasUpdate && res.latest) {
              localStorage.setItem(UPD_VER_KEY, res.latest);
              showUpdateIfAny(res.latest);
            } else {
              localStorage.removeItem(UPD_VER_KEY);
              if (updBtn) updBtn.style.display = "none";
            }
          } catch (_) {}
        });
      }
    } catch (_) {}

    applyLockState();
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: "GET_MUTE" }, (res) => {
        if (res && typeof res.muted === "boolean") {
          isMuted = res.muted;
          updateMuteIcon();
        }
      });
    }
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

    const displayFps = typeof perfState.fps === "number" && perfState.fps > 0 ? perfState.fps : currentFps;
    const up = fmtUptime(Date.now() - START_TS);
    const ram = getRamMB();
    const online = navigator.onLine;
    const ramText = ram !== null ? `${ram} MB` : "-- MB";
    const cap = perfState.fpsCap || 0;
    const stalls = perfState.stalls || 0;
    const gpuLost = !!perfState.gpuLost;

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
    if (elRam) {
      elRam.textContent = ramText;
      elRam.className = "stat " + (ram !== null && ram >= 1200 ? "bad" : ram !== null && ram >= 700 ? "warn" : "");
    }
    if (lockStatsEl) {
      const stallTxt = gpuLost ? "⚠️GPU" : `⚡${stalls}`;
      lockStatsEl.textContent = `🔒 ล็อกจออยู่ | ${online ? "🟢" : "🔴"} ⏱ ${up} | ${displayFps} FPS | ${stallTxt} | ${ramText}`;
    }
  }

  function init() {
    mountHud();
    updateMetrics();
    setInterval(updateMetrics, 2000);
  }

  // Lift focused login inputs up so Android keyboard doesn't cover saved-password dropdown
  let liftedEl = null;
  let liftedOrigTransform = "";
  function resetLift() {
    if (liftedEl) {
      liftedEl.style.transform = liftedOrigTransform;
      liftedEl = null;
      liftedOrigTransform = "";
    }
  }
  function liftInputForKeyboard(target) {
    if (!target || !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (target.closest && target.closest("#roz-mobile-hud-host")) return;
    resetLift();
    const rect = target.getBoundingClientRect();
    if (rect.top > 90) {
      let container = target.closest("form") || target.parentElement;
      let cur = target.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const st = getComputedStyle(cur);
        if (st.position === "fixed" || st.position === "absolute") {
          container = cur;
          break;
        }
        cur = cur.parentElement;
      }
      if (!container || container === document.body || container === document.documentElement) {
        container = target.closest("form") || target;
      }
      const shift = Math.min(rect.top - 48, window.innerHeight * 0.45);
      if (shift > 10) {
        liftedEl = container;
        liftedOrigTransform = container.style.transform || "";
        container.style.transform = (liftedOrigTransform ? liftedOrigTransform + " " : "") + `translateY(-${Math.round(shift)}px)`;
      }
    }
  }
  document.addEventListener("focusin", (e) => {
    setTimeout(() => liftInputForKeyboard(e.target), 120);
  }, true);
  document.addEventListener("focusout", () => {
    setTimeout(() => {
      const ae = document.activeElement;
      if (!ae || !(ae instanceof HTMLInputElement || ae instanceof HTMLTextAreaElement)) {
        resetLift();
      }
    }, 150);
  }, true);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
      if (document.activeElement) liftInputForKeyboard(document.activeElement);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
