chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab && sender.tab.id;
  if (!tabId) return;

  if (msg.type === "GET_MUTE") {
    chrome.tabs.get(tabId, (tab) => {
      sendResponse({ muted: Boolean(tab && tab.mutedInfo && tab.mutedInfo.muted) });
    });
    return true;
  }

  if (msg.type === "TOGGLE_MUTE") {
    chrome.tabs.get(tabId, (tab) => {
      const next = !(tab && tab.mutedInfo && tab.mutedInfo.muted);
      chrome.tabs.update(tabId, { muted: next }, () => {
        sendResponse({ muted: next });
      });
    });
    return true;
  }

  if (msg.type === "RELOAD") {
    chrome.tabs.reload(tabId, { bypassCache: false });
    sendResponse({ ok: true });
    return;
  }

  if (msg.type === "HARD_RELOAD") {
    chrome.tabs.reload(tabId, { bypassCache: true });
    sendResponse({ ok: true });
    return;
  }

  if (msg.type === "CHECK_UPDATE") {
    const current = chrome.runtime.getManifest().version || "0";
    const cmp = (a, b) => {
      const pa = String(a).split(".").map(Number);
      const pb = String(b).split(".").map(Number);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const na = pa[i] || 0, nb = pb[i] || 0;
        if (na > nb) return 1;
        if (na < nb) return -1;
      }
      return 0;
    };
    fetch("https://raw.githubusercontent.com/beerza991/rozclub-toolkit/main/android/roz-bot-hud-ext/manifest.json", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        const latest = data && data.version ? String(data.version) : current;
        sendResponse({ ok: true, current, latest, hasUpdate: cmp(latest, current) > 0 });
      })
      .catch(() => sendResponse({ ok: false, current, latest: current, hasUpdate: false }));
    return true;
  }
});
