(() => {
  if (window.top !== window.self) return;

  const cfg = window.__ROZ_HUD_CONFIG || {};
  const NUM = String(cfg.num || "1");
  const BADGE = String(cfg.badge || "1️⃣");
  const BASE_LABEL = `${BADGE} [จอ ${NUM}]`;
  const START_TS = Date.now();
  const COLLAPSE_KEY = "roz_hud_collapsed_" + NUM;

  let frames = 0;
  let lastFpsTime = performance.now();
  let currentFps = 0;
  let isMuted = false;
  let collapsed = false;
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) === "1"; } catch (_) {}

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
  let elUptime, elFps, elRam, elNet, elMuteBtn, barEl, pillEl;

  function updateMuteIcon() {
    if (!elMuteBtn) return;
    elMuteBtn.textContent = isMuted ? "🔇" : "🔊";
    elMuteBtn.title = isMuted ? "เปิดเสียงจอนี้" : "ปิดเสียงจอนี้";
    elMuteBtn.style.opacity = isMuted ? "0.65" : "1";
  }

  function applyCollapseState() {
    if (!barEl || !pillEl) return;
    barEl.style.display = collapsed ? "none" : "flex";
    pillEl.style.display = collapsed ? "flex" : "none";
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
          height: 26px;
          padding: 0 8px;
          background: rgba(18, 18, 22, 0.92);
          border-bottom: 1px solid rgba(245, 130, 48, 0.45);
          color: #f2f2f7;
          font-size: 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .group { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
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
        .pill {
          pointer-events: auto;
          position: fixed;
          top: 4px;
          right: 6px;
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
          cursor: pointer;
        }
        .pill:hover { background: rgba(38, 24, 18, 0.96); }
      </style>
      <div class="bar" id="bar">
        <div class="group">
          <span class="badge">${BADGE} จอ ${NUM}</span>
          <span class="stat" id="net" title="สถานะการเชื่อมต่อ">🟢</span>
          <span class="stat" id="uptime" title="เวลาที่เปิดจอนี้">⏱ 0m</span>
          <span class="stat" id="fps" title="เฟรมเรตเรียลไทม์">-- FPS</span>
          <span class="stat" id="ram" title="JS Heap RAM ของหน้าเว็บ">-- MB</span>
        </div>
        <div class="group">
          <button class="btn" id="btn-reload" title="รีเฟรชหน้าเกม (Cmd+R)">🔄 รีเฟรช</button>
          <button class="btn btn-hard" id="btn-hard" title="ล้างแคชแล้วรีเฟรช (Hard Reload)">🧹 Hard</button>
          <button class="btn" id="btn-mute" title="เปิด/ปิดเสียงเฉพาะจอนี้">🔊</button>
          <button class="btn" id="btn-hide" title="พับเก็บแถบ">−</button>
        </div>
      </div>
      <div class="pill" id="pill" title="คลิกเพื่อเปิดแถบควบคุม">${BADGE} จอ ${NUM}</div>
    `;

    (document.body || document.documentElement).appendChild(host);

    barEl = shadow.getElementById("bar");
    pillEl = shadow.getElementById("pill");
    elUptime = shadow.getElementById("uptime");
    elFps = shadow.getElementById("fps");
    elRam = shadow.getElementById("ram");
    elNet = shadow.getElementById("net");
    elMuteBtn = shadow.getElementById("btn-mute");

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
    shadow.getElementById("btn-hide").addEventListener("click", () => {
      collapsed = true;
      try { localStorage.setItem(COLLAPSE_KEY, "1"); } catch (_) {}
      applyCollapseState();
    });
    pillEl.addEventListener("click", () => {
      collapsed = false;
      try { localStorage.setItem(COLLAPSE_KEY, "0"); } catch (_) {}
      applyCollapseState();
    });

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

    const up = fmtUptime(Date.now() - START_TS);
    const ram = getRamMB();
    const online = navigator.onLine;
    const isLag = currentFps > 0 && currentFps < 15;

    const ramText = ram !== null ? `${ram} MB` : "-- MB";
    const warnPrefix = !online ? "🔴 " : (isLag ? "⚠️ " : "");
    currentTitle = `${warnPrefix}${BASE_LABEL} | ⏱ ${up} | ${currentFps} FPS | ${ramText}`;
    applyTitle();

    if (elUptime) elUptime.textContent = `⏱ ${up}`;
    if (elNet) {
      elNet.textContent = online ? "🟢" : "🔴";
      elNet.title = online ? "Online" : "Offline (เน็ตหลุด)";
    }
    if (elFps) {
      elFps.textContent = `${currentFps} FPS`;
      elFps.className = "stat " + (currentFps < 15 ? "bad" : currentFps < 30 ? "warn" : "ok");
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
