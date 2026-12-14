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
});
