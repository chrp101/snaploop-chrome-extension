// SnapLoop Background Service Worker (Manifest V3 — v1.1.0)

async function configureSidePanel() {
  try {
    if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  } catch (err) {
    console.warn('[SnapLoop] Failed to set sidePanel behavior:', err);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanel();
});

configureSidePanel();

// Persist picked region, dynamic button fingerprint, or fixed coordinates into chrome.storage.local
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'SNAPLOOP_RECT_PICKED' && message.rect) {
    chrome.storage.local.get(['snaploopSettings'], (res) => {
      const current = res.snaploopSettings || {};
      const updated = {
        ...current,
        captureMode: 'rectangle',
        rect: message.rect
      };
      chrome.storage.local.set({ snaploopSettings: updated }, () => {
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (message.type === 'SNAPLOOP_ELEMENT_PICKED' && message.elementTarget) {
    chrome.storage.local.get(['snaploopSettings'], (res) => {
      const current = res.snaploopSettings || {};
      const updated = {
        ...current,
        clickTargetMode: 'element',
        elementTarget: message.elementTarget
      };
      chrome.storage.local.set({ snaploopSettings: updated }, () => {
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (message.type === 'SNAPLOOP_CLICK_PICKED' && message.point) {
    chrome.storage.local.get(['snaploopSettings'], (res) => {
      const current = res.snaploopSettings || {};
      const updated = {
        ...current,
        clickTargetMode: 'coordinates',
        clickPoint: message.point
      };
      chrome.storage.local.set({ snaploopSettings: updated }, () => {
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  return false;
});
