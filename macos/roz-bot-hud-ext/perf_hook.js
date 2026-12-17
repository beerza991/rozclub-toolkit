(() => {
  if (window.top !== window.self) return;
  if (window.__ROZ_PERF_HOOKED) return;
  window.__ROZ_PERF_HOOKED = true;

  const FPS_KEY = "roz_fps_cap";
  const DPR_KEY = "roz_dpr_mode";

  const origRAF = window.requestAnimationFrame.bind(window);
  const origCAF = window.cancelAnimationFrame.bind(window);
  const nativeDpr = window.devicePixelRatio || 1;

  let fpsCap = 0; // 0 = Full, 30 = 30 FPS, 15 = 15 FPS, 10 = 10 FPS
  let dprMode = "native"; // "native" | "1" | "0.75" | "0.5"
  try {
    const savedFps = parseInt(localStorage.getItem(FPS_KEY) || "0", 10);
    if (savedFps === 10 || savedFps === 15 || savedFps === 30) fpsCap = savedFps;
    const savedDpr = localStorage.getItem(DPR_KEY);
    if (savedDpr === "1" || savedDpr === "0.75" || savedDpr === "0.5" || savedDpr === "native") dprMode = savedDpr;
  } catch (_) {}

  // 1. DPR Cap (inspired by roBrowserLegacy Renderer.resize quality * dpr)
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

  // 2. Eco FPS Pacer (inspired by roBrowserLegacy FramePacer)
  let rafQueue = [];
  let rafScheduled = false;
  let lastDispatch = 0;
  let nextFakeId = 1000000;
  const cancelledIds = new Set();

  let nativeFrames = 0;
  let gameFrames = 0;
  let currentFps = 0;
  let lastFpsTs = performance.now();

  function pump(ts) {
    rafScheduled = false;
    if (fpsCap > 0) {
      const interval = 1000 / fpsCap;
      if (ts - lastDispatch < interval - 2) {
        rafScheduled = true;
        origRAF(pump);
        return;
      }
    }
    lastDispatch = ts;
    if (rafQueue.length > 0) {
      gameFrames++;
      const batch = rafQueue;
      rafQueue = [];
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        if (cancelledIds.has(item.id)) {
          cancelledIds.delete(item.id);
          continue;
        }
        try {
          item.cb(ts);
        } catch (err) {
          console.error("[ROZ Perf] rAF callback error:", err);
        }
      }
    }
  }

  function applyRafHook() {
    if (fpsCap > 0) {
      window.requestAnimationFrame = function (cb) {
        const id = nextFakeId++;
        rafQueue.push({ id, cb });
        if (!rafScheduled) {
          rafScheduled = true;
          origRAF(pump);
        }
        return id;
      };
      window.cancelAnimationFrame = function (id) {
        if (id >= 1000000) {
          cancelledIds.add(id);
        } else {
          origCAF(id);
        }
      };
    } else {
      window.requestAnimationFrame = origRAF;
      window.cancelAnimationFrame = origCAF;
    }
  }

  applyRafHook();

  // 3. Stall / Jank & WebGL Context Lost Monitor (inspired by PerfProbe & Renderer)
  let lastMonitorTs = performance.now();
  let wasHidden = document.hidden;
  let stallTimestamps = [];
  let gpuLost = false;

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      wasHidden = true;
    } else {
      lastMonitorTs = performance.now();
      setTimeout(() => { wasHidden = false; }, 500);
    }
  });

  document.addEventListener("webglcontextlost", () => {
    gpuLost = true;
    emitState();
  }, true);

  document.addEventListener("webglcontextrestored", () => {
    gpuLost = false;
    emitState();
  }, true);

  function getStallCount() {
    const cutoff = Date.now() - 60000;
    while (stallTimestamps.length && stallTimestamps[0] < cutoff) {
      stallTimestamps.shift();
    }
    return stallTimestamps.length;
  }

  function getState() {
    return {
      fps: currentFps,
      fpsCap,
      dprMode,
      nativeDpr: Math.round(nativeDpr * 100) / 100,
      stalls: getStallCount(),
      gpuLost
    };
  }

  function emitState() {
    try {
      window.dispatchEvent(new CustomEvent("roz-perf-state", { detail: getState() }));
    } catch (_) {}
  }

  function monitorTick(ts) {
    nativeFrames++;
    const dt = ts - lastMonitorTs;
    lastMonitorTs = ts;

    const threshold = fpsCap > 0 ? Math.max(55, (1000 / fpsCap) * 1.8) : 50;
    if (!wasHidden && !document.hidden && dt > threshold && dt < 5000) {
      stallTimestamps.push(Date.now());
    }

    const elapsed = (ts - lastFpsTs) / 1000;
    if (elapsed >= 0.5) {
      const count = fpsCap > 0 ? (gameFrames > 0 ? gameFrames : nativeFrames) : nativeFrames;
      currentFps = Math.round(count / elapsed);
      nativeFrames = 0;
      gameFrames = 0;
      lastFpsTs = ts;
    }

    origRAF(monitorTick);
  }
  origRAF(monitorTick);

  setInterval(emitState, 1000);

  function setFpsCap(cap) {
    fpsCap = (cap === 10 || cap === 15 || cap === 30) ? cap : 0;
    try { localStorage.setItem(FPS_KEY, String(fpsCap)); } catch (_) {}
    applyRafHook();
    emitState();
  }

  function setDprMode(mode) {
    dprMode = (mode === "1" || mode === "0.75" || mode === "0.5") ? mode : "native";
    try { localStorage.setItem(DPR_KEY, dprMode); } catch (_) {}
    try { window.dispatchEvent(new Event("resize")); } catch (_) {}
    emitState();
  }

  window.addEventListener("roz-perf-cmd", (e) => {
    const d = e && e.detail;
    if (!d) return;
    if (d.type === "CYCLE_FPS") {
      const next = fpsCap === 0 ? 30 : fpsCap === 30 ? 15 : fpsCap === 15 ? 10 : 0;
      setFpsCap(next);
    } else if (d.type === "CYCLE_DPR") {
      const next = dprMode === "native" ? "1" : dprMode === "1" ? "0.75" : dprMode === "0.75" ? "0.5" : "native";
      setDprMode(next);
    } else if (d.type === "TOGGLE_PROFILE") {
      const isBot = fpsCap === 10 && dprMode === "0.5";
      setFpsCap(isBot ? 0 : 10);
      setDprMode(isBot ? "native" : "0.5");
    } else if (d.type === "GET_STATE") {
      emitState();
    }
  });

  window.__ROZ_PERF__ = { getState, setFpsCap, setDprMode };
})();
