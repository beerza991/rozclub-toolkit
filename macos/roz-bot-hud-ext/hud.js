(() => {
  if (window.top !== window.self) return;

  const cfg = window.__ROZ_HUD_CONFIG || {};
  const NUM = String(cfg.num || "1");
  const BADGE = String(cfg.badge || "1️⃣");
  const BASE_LABEL = `${BADGE} [จอ ${NUM}]`;
  const START_TS = Date.now();
  const COLLAPSE_KEY = "roz_hud_collapsed_" + NUM;
  const POS_KEY = "roz_hud_pos_" + NUM;
  const WAKE_KEY = "roz_wake_lock_" + NUM;
  const DEFAULT_POS = { x: 6, y: 4 };

  let frames = 0;
  let lastFpsTime = performance.now();
  let currentFps = 0;
  let isMuted = false;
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

  // Lightweight frame counter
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

  let currentTitle = `${BASE_LABEL} ROZ Brave ${NUM}`;
  function applyTitle() {
    if (document.title !== currentTitle) {
      document.title = currentTitle;
    }
  }
  applyTitle();

  const titleObserver = new MutationObserver(applyTitle);
  function observeHead() {
    const head = document.head || document.documentElement;
    if (head) titleObserver.observe(head, { subtree: true, childList: true, characterData: true });
    applyTitle();
  }

  // UI refs
  let elUptime, elFps, elStall, elRam, elNet, elMuteBtn, elDimBtn, elModeBtn, elFpsBtn, elDprBtn, elWakeBtn, barEl, stripEl, pillEl, dimOverlayEl, elStripNet, elStripFps, elStripModeBtn, elStripDimBtn;

  function applyDimState() {
    if (dimOverlayEl) {
      if (dimLevel === 0) {
        dimOverlayEl.style.display = "none";
      } else {
        dimOverlayEl.style.display = "block";
        dimOverlayEl.style.background = dimLevel === 2 ? "rgba(0, 0, 0, 0.90)" : "rgba(0, 0, 0, 0.78)";
      }
    }
    if (elDimBtn) {
      const label = dimLevel === 0 ? "🌙 หรี่จอ" : dimLevel === 1 ? "🌙 มืด" : "🌑 มืดสุด";
      elDimBtn.textContent = label;
      elDimBtn.classList.toggle("btn-active", dimLevel > 0);
    }
    if (elStripDimBtn) {
      elStripDimBtn.textContent = dimLevel === 2 ? "🌑" : "🌙";
      elStripDimBtn.classList.toggle("btn-active", dimLevel > 0);
    }
  }

  function applyWakeButton() {
    if (!elWakeBtn) return;
    elWakeBtn.textContent = wakeLockOn ? "🔆 ตื่น" : "🔆";
    elWakeBtn.classList.toggle("btn-active", wakeLockOn);
  }

  function shieldEvents(el) {
    if (!el) return;
    const stop = (e) => { e.stopPropagation(); };
    ["touchstart", "touchmove", "touchend", "touchcancel", "pointerdown", "pointermove", "pointerup", "pointercancel", "mousedown", "mousemove", "mouseup", "click", "dblclick", "contextmenu"].forEach((ev) => {
      el.addEventListener(ev, stop, { passive: true });
    });
    el.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  }

  function updatePerfButtons() {
    const cap = perfState.fpsCap || 0;
    const dpr = perfState.dprMode || "native";
    if (elModeBtn) {
      const isBot = cap === 10 && dpr === "0.5";
      const isPlay = cap === 0 && dpr === "native";
      elModeBtn.textContent = isBot ? "🤖 บอท" : isPlay ? "⚔️ เล่นเอง" : "🎛️ เอง";
      elModeBtn.classList.toggle("btn-active", isBot);
      if (elStripModeBtn) {
        elStripModeBtn.textContent = isBot ? "🤖" : isPlay ? "⚔️" : "🎛️";
        elStripModeBtn.classList.toggle("btn-active", isBot);
      }
    }
    if (elFpsBtn) {
      elFpsBtn.textContent = cap > 0 ? `⚡ ${cap}` : "⚡ Full";
      elFpsBtn.classList.toggle("btn-active", cap > 0);
    }
    if (elDprBtn) {
      elDprBtn.textContent = dpr === "native" ? "📉 HD" : `📉 ${dpr}x`;
      elDprBtn.classList.toggle("btn-active", dpr !== "native");
    }
  }

  function updateMuteIcon() {
    if (!elMuteBtn) return;
    elMuteBtn.textContent = isMuted ? "🔇" : "🔊";
    elMuteBtn.title = isMuted ? "เปิดเสียงจอนี้" : "ปิดเสียงจอนี้";
    elMuteBtn.style.opacity = isMuted ? "0.65" : "1";
  }

  function applyHudPos(clamp) {
    if (!barEl || !stripEl || !pillEl) return;
    if (clamp) {
      const activeEl = viewMode === 1 ? pillEl : viewMode === 2 ? stripEl : barEl;
      const w = activeEl.offsetWidth || (viewMode === 1 ? 80 : viewMode === 2 ? 230 : 300);
      const h = activeEl.offsetHeight || (viewMode === 0 ? 90 : 26);
      const maxX = Math.max(4, (window.innerWidth || 800) - w - 4);
      const maxY = Math.max(4, (window.innerHeight || 600) - h - 4);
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
    barEl.style.display = viewMode === 0 ? "flex" : "none";
    stripEl.style.display = viewMode === 2 ? "flex" : "none";
    pillEl.style.display = viewMode === 1 ? "flex" : "none";
    applyHudPos(true);
  }

  function mountHud() {
    if (document.getElementById("roz-bot-hud-host")) return;
    const host = document.createElement("div");
    host.id = "roz-bot-hud-host";
    host.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;pointer-events:none;";
    const shadow = host.attachShadow({ mode: "open" });

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif; user-select: none; }
        .bar {
          pointer-events: auto;
          position: fixed;
          top: 4px;
          left: 6px;
          z-index: 3;
          max-width: min(330px, 48vw);
          padding: 5px 7px;
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.65);
          border-radius: 10px;
          color: #f2f2f7;
          font-size: 11.5px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          box-shadow: 0 3px 12px rgba(0, 0, 0, 0.45);
        }
        .row { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; width: 100%; }
        .row-head { justify-content: space-between; cursor: move; }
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
          padding: 1px 6px;
          border-radius: 4px;
          background: rgba(245, 100, 32, 0.28);
          border: 1px solid rgba(245, 130, 48, 0.5);
        }
        .stat { color: #d1d1d6; font-variant-numeric: tabular-nums; }
        .ok { color: #52e07a; }
        .warn { color: #ffd15c; }
        .bad { color: #ff5c5c; font-weight: 700; }
        .btn {
          pointer-events: auto;
          background: rgba(255, 255, 255, 0.1);
          color: #fff;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 4px;
          height: 20px;
          padding: 0 7px;
          font-size: 11px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 3px;
        }
        .btn:hover { background: rgba(255, 255, 255, 0.22); }
        .btn:active { background: rgba(255, 255, 255, 0.3); }
        .btn-hard { border-color: rgba(255, 160, 64, 0.55); color: #ffd299; }
        .btn-active { border-color: rgba(82, 224, 122, 0.75); background: rgba(82, 224, 122, 0.18); color: #9cf5b2; }
        .btn-upd { border-color: rgba(255, 209, 92, 0.85); background: rgba(255, 209, 92, 0.2); color: #ffe082; display: none; }
        .strip {
          pointer-events: auto;
          position: fixed;
          top: 4px;
          left: 6px;
          z-index: 3;
          height: 26px;
          padding: 0 6px;
          border-radius: 13px;
          background: rgba(18, 18, 22, 0.92);
          border: 1px solid rgba(245, 130, 48, 0.65);
          color: #f2f2f7;
          font-size: 11px;
          display: none;
          align-items: center;
          gap: 5px;
          cursor: move;
          white-space: nowrap;
        }
        .sbtn { height: 18px; min-width: 18px; padding: 0 5px; font-size: 10px; }
        .pill {
          pointer-events: auto;
          position: fixed;
          top: 4px;
          left: 6px;
          z-index: 3;
          height: 22px;
          padding: 0 8px;
          border-radius: 11px;
          background: rgba(18, 18, 22, 0.88);
          border: 1px solid rgba(245, 130, 48, 0.65);
          color: #ffd866;
          font-size: 11px;
          font-weight: 700;
          display: none;
          align-items: center;
          gap: 4px;
          cursor: move;
        }
        .pill:hover { background: rgba(38, 24, 18, 0.96); }
      </style>
      <div class="dim-overlay" id="dim-overlay"></div>
      <div class="bar" id="bar">
        <div class="row row-head">
          <div class="group">
            <span class="badge">${BADGE} จอ ${NUM}</span>
            <span class="stat" id="net" title="สถานะการเชื่อมต่อ">🟢</span>
            <span class="stat" id="uptime" title="เวลาที่เปิดจอนี้">⏱ 0m</span>
            <span class="stat" id="fps" title="เฟรมเรตเรียลไทม์">-- FPS</span>
            <span class="stat" id="stall" title="อาการกระตุก (>50ms) ใน 1 นาทีล่าสุด">⚡ 0</span>
            <span class="stat" id="ram" title="JS Heap RAM ของหน้าเว็บ">-- MB</span>
          </div>
          <div class="group">
            <button class="btn" id="btn-reset-pos" title="รีเซ็ตตำแหน่ง HUD กลับมุมซ้ายบน" style="padding:0 4px;">📌</button>
            <button class="btn" id="btn-strip" title="ย่อเป็นแถบเดียว" style="padding:0 4px;">◫</button>
            <button class="btn" id="btn-hide" title="พับเหลือป้ายเล็ก">−</button>
          </div>
        </div>
        <div class="row">
          <button class="btn" id="btn-mode" title="สลับโหมด ⚔️ เล่นเอง (Full/HD) ↔ 🤖 บอท (10FPS/0.5x)">⚔️ เล่นเอง</button>
          <button class="btn" id="btn-fps" title="จำกัด FPS โหมดบอท (Full / 30 / 15 / 10)">⚡ Full</button>
          <button class="btn" id="btn-dpr" title="ลดความละเอียดภาพ WebGL (HD / 1x / 0.75x / 0.5x)">📉 HD</button>
        </div>
        <div class="row">
          <button class="btn" id="btn-dim-hud" title="หรี่จอ 3 ระดับ (สว่าง / มืด / มืดสุด)">🌙 หรี่จอ</button>
          <button class="btn" id="btn-wake" title="กันจอดับเอง (Wake Lock)">🔆</button>
          <button class="btn" id="btn-reload" title="รีเฟรชหน้าเกม (Cmd+R)">🔄 รีเฟรช</button>
          <button class="btn btn-hard" id="btn-hard" title="ล้างแคชแล้วรีเฟรช (Hard Reload)">🧹 Hard</button>
          <button class="btn" id="btn-mute" title="เปิด/ปิดเสียงเฉพาะจอนี้">🔊</button>
          <button class="btn btn-upd" id="btn-upd" title="มีเวอร์ชันใหม่บน GitHub">🆕</button>
        </div>
      </div>
      <div class="strip" id="strip">
        <span class="stat" id="strip-net">🟢</span>
        <span class="stat" id="strip-fps">-- FPS</span>
        <button class="btn sbtn" id="strip-mode" title="สลับโหมด">⚔️</button>
        <button class="btn sbtn" id="strip-dim" title="หรี่จอ 3 ระดับ">🌙</button>
        <button class="btn sbtn" id="strip-expand" title="กางเต็ม">+</button>
        <button class="btn sbtn" id="strip-pill" title="พับเหลือป้าย">−</button>
      </div>
      <div class="pill" id="pill" title="คลิกเพื่อเปิดแถบควบคุม">${BADGE} จอ ${NUM}</div>
    `;

    (document.body || document.documentElement).appendChild(host);

    barEl = shadow.getElementById("bar");
    stripEl = shadow.getElementById("strip");
    pillEl = shadow.getElementById("pill");
    shieldEvents(barEl);
    shieldEvents(stripEl);
    shieldEvents(pillEl);
    dimOverlayEl = shadow.getElementById("dim-overlay");
    elUptime = shadow.getElementById("uptime");
    elFps = shadow.getElementById("fps");
    elStall = shadow.getElementById("stall");
    elRam = shadow.getElementById("ram");
    elNet = shadow.getElementById("net");
    elMuteBtn = shadow.getElementById("btn-mute");
    elDimBtn = shadow.getElementById("btn-dim-hud");
    elWakeBtn = shadow.getElementById("btn-wake");
    elModeBtn = shadow.getElementById("btn-mode");
    elFpsBtn = shadow.getElementById("btn-fps");
    elDprBtn = shadow.getElementById("btn-dpr");
    elStripNet = shadow.getElementById("strip-net");
    elStripFps = shadow.getElementById("strip-fps");
    elStripModeBtn = shadow.getElementById("strip-mode");
    elStripDimBtn = shadow.getElementById("strip-dim");

    elDimBtn.addEventListener("click", () => { dimLevel = (dimLevel + 1) % 3; applyDimState(); });
    elWakeBtn.addEventListener("click", () => {
      wakeLockOn = !wakeLockOn;
      try { localStorage.setItem(WAKE_KEY, wakeLockOn ? "1" : "0"); } catch (_) {}
      applyWakeButton();
      syncWakeLock();
    });
    shadow.getElementById("strip-mode").addEventListener("click", () => sendPerfCmd("TOGGLE_PROFILE"));
    shadow.getElementById("strip-dim").addEventListener("click", () => { dimLevel = (dimLevel + 1) % 3; applyDimState(); });
    shadow.getElementById("strip-expand").addEventListener("click", () => setViewMode(0));
    shadow.getElementById("strip-pill").addEventListener("click", () => setViewMode(1));
    shadow.getElementById("btn-reset-pos").addEventListener("click", resetHudPos);
    shadow.getElementById("btn-strip").addEventListener("click", () => setViewMode(2));
    applyDimState();
    applyWakeButton();
    syncWakeLock();

    elModeBtn.addEventListener("click", () => sendPerfCmd("TOGGLE_PROFILE"));
    elFpsBtn.addEventListener("click", () => sendPerfCmd("CYCLE_FPS"));
    elDprBtn.addEventListener("click", () => sendPerfCmd("CYCLE_DPR"));
    updatePerfButtons();
    sendPerfCmd("GET_STATE");

    shadow.getElementById("btn-reload").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "RELOAD" });
    });
    shadow.getElementById("btn-hard").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "HARD_RELOAD" });
    });
    elMuteBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "TOGGLE_MUTE" }, (res) => {
        if (res && typeof res.muted === "boolean") {
          isMuted = res.muted;
          updateMuteIcon();
        }
      });
    });
    shadow.getElementById("btn-hide").addEventListener("click", () => setViewMode(1));
    makeDraggable(shadow.querySelector(".row-head"), null);
    makeDraggable(stripEl, null);
    makeDraggable(pillEl, () => setViewMode(0));
    window.addEventListener("resize", () => applyHudPos(true));

    const updBtn = shadow.getElementById("btn-upd");
    updBtn.addEventListener("click", () => {
      window.open("https://github.com/beerza991/rozclub-toolkit", "_blank");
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
      if (Date.now() - lastCheck > 3600000) {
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

    applyCollapseState();
    chrome.runtime.sendMessage({ type: "GET_MUTE" }, (res) => {
      if (res && typeof res.muted === "boolean") {
        isMuted = res.muted;
        updateMuteIcon();
      }
    });
  }

  function updateMetrics() {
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
    const cap = perfState.fpsCap || 0;
    const stalls = perfState.stalls || 0;
    const gpuLost = !!perfState.gpuLost;
    const isLag = gpuLost || stalls >= 5 || (cap === 0 && displayFps > 0 && displayFps < 15);

    const ramText = ram !== null ? `${ram} MB` : "-- MB";
    const warnPrefix = !online ? "🔴 " : (isLag ? "⚠️ " : "");
    currentTitle = `${warnPrefix}${BASE_LABEL} | ⏱ ${up} | ${displayFps} FPS | ${ramText}`;
    applyTitle();

    if (elUptime) elUptime.textContent = `⏱ ${up}`;
    if (elNet) {
      elNet.textContent = online ? "🟢" : "🔴";
      elNet.title = online ? "Online" : "Offline (เน็ตหลุด)";
    }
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
        elStall.textContent = "⚠️ GPUหลุด";
        elStall.className = "stat bad";
      } else {
        elStall.textContent = `⚡ ${stalls}`;
        elStall.className = "stat " + (stalls >= 5 ? "bad" : stalls >= 1 ? "warn" : "ok");
      }
    }
    if (elRam) {
      elRam.textContent = `🧠 ${ramText}`;
      elRam.className = "stat " + (ram !== null && ram >= 1200 ? "bad" : ram !== null && ram >= 700 ? "warn" : "");
    }
  }

  function init() {
    observeHead();
    mountHud();
    updateMetrics();
    setInterval(updateMetrics, 2000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
