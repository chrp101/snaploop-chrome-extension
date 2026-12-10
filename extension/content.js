// SnapLoop Content Script — Interactive Rectangle Snipper, Click Target Picker & Click Simulator
(() => {
  if (window.__snaploopContentLoaded) {
    return;
  }
  window.__snaploopContentLoaded = true;

  const HOST_ID = 'snaploop-overlay-host';
  let activeCleanup = null;
  let previewTimer = null;

  function removeExistingHost() {
    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = null;
    }
    if (typeof activeCleanup === 'function') {
      const fn = activeCleanup;
      activeCleanup = null;
      try {
        fn();
      } catch (_) {}
    }
    const existing = document.getElementById(HOST_ID);
    if (existing) {
      existing.remove();
    }
  }

  function createShadowOverlay() {
    removeExistingHost();
    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = [
      'position: fixed !important',
      'inset: 0 !important',
      'width: 100vw !important',
      'height: 100vh !important',
      'z-index: 2147483647 !important',
      'margin: 0 !important',
      'padding: 0 !important',
      'border: 0 !important',
      'background: transparent !important',
      'pointer-events: auto !important'
    ].join(';');

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      * {
        box-sizing: border-box;
        font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
        user-select: none;
      }
      .surface {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        cursor: crosshair;
      }
      .surface.dimmed {
        background: rgba(10, 14, 20, 0.48);
      }
      .banner {
        position: fixed;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(24, 28, 36, 0.96);
        color: #f3f6fb;
        border: 1px solid rgba(76, 194, 255, 0.45);
        border-radius: 999px;
        padding: 8px 18px;
        font-size: 13px;
        font-weight: 500;
        letter-spacing: 0.1px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        display: flex;
        align-items: center;
        gap: 10px;
        pointer-events: none;
        z-index: 10;
        white-space: nowrap;
      }
      .banner-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #4cc2ff;
        box-shadow: 0 0 8px #4cc2ff;
      }
      .banner-coords {
        color: #4cc2ff;
        font-family: Consolas, "SFMono-Regular", monospace;
        font-size: 12px;
      }
      .selection-box {
        position: fixed;
        border: 2px solid #4cc2ff;
        border-radius: 3px;
        background: transparent;
        box-shadow: 0 0 0 9999px rgba(10, 14, 20, 0.56), 0 0 14px rgba(76, 194, 255, 0.35);
        pointer-events: none;
        display: none;
      }
      .selection-handle {
        position: absolute;
        width: 8px;
        height: 8px;
        background: #ffffff;
        border: 2px solid #0078d4;
        border-radius: 2px;
      }
      .selection-handle.tl { top: -5px; left: -5px; }
      .selection-handle.tr { top: -5px; right: -5px; }
      .selection-handle.bl { bottom: -5px; left: -5px; }
      .selection-handle.br { bottom: -5px; right: -5px; }
      .badge {
        position: fixed;
        background: rgba(20, 24, 31, 0.96);
        color: #e9eef7;
        border: 1px solid rgba(76, 194, 255, 0.45);
        border-radius: 6px;
        padding: 5px 9px;
        font-size: 11.5px;
        font-family: Consolas, "SFMono-Regular", monospace;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
        pointer-events: none;
        white-space: nowrap;
        z-index: 11;
      }
      .elem-highlight {
        position: fixed;
        border: 1.5px dashed rgba(76, 194, 255, 0.85);
        background: rgba(76, 194, 255, 0.10);
        border-radius: 4px;
        pointer-events: none;
        display: none;
      }
      .bullseye {
        position: fixed;
        width: 28px;
        height: 28px;
        margin-left: -14px;
        margin-top: -14px;
        border-radius: 50%;
        border: 2px solid #ff6b6b;
        background: rgba(255, 107, 107, 0.16);
        box-shadow: 0 0 12px rgba(255, 107, 107, 0.55);
        pointer-events: none;
        display: none;
      }
      .bullseye::after {
        content: "";
        position: absolute;
        left: 50%;
        top: 50%;
        width: 6px;
        height: 6px;
        margin-left: -3px;
        margin-top: -3px;
        border-radius: 50%;
        background: #ff6b6b;
      }
      .preview-rect {
        position: fixed;
        border: 2px solid #4cc2ff;
        background: rgba(76, 194, 255, 0.12);
        box-shadow: 0 0 18px rgba(76, 194, 255, 0.4);
        border-radius: 3px;
        pointer-events: none;
      }
    `;
    shadow.appendChild(style);
    (document.documentElement || document.body).appendChild(host);
    return { host, shadow };
  }

  function describeElement(el) {
    if (!el || !el.tagName) return 'page';
    const tag = el.tagName.toLowerCase();
    const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 28);
    if (text) {
      return `<${tag}> "${text}"`;
    }
    if (el.id) {
      return `<${tag}#${el.id.slice(0, 20)}>`;
    }
    return `<${tag}>`;
  }

  function deepElementFromPoint(x, y) {
    const elements = document.elementsFromPoint(x, y);
    let target = null;
    for (const candidate of elements) {
      if (candidate.id === HOST_ID) continue;
      target = candidate;
      break;
    }
    while (target && target.shadowRoot && typeof target.shadowRoot.elementFromPoint === 'function') {
      const inner = target.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === target) break;
      target = inner;
    }
    return target;
  }

  function startRectanglePicker() {
    const { shadow } = createShadowOverlay();
    const surface = document.createElement('div');
    surface.className = 'surface dimmed';

    const banner = document.createElement('div');
    banner.className = 'banner';
    banner.innerHTML = `<span class="banner-dot"></span><span>Drag to select capture rectangle &bull; Esc to cancel</span><span class="banner-coords" id="coords">0, 0</span>`;

    const box = document.createElement('div');
    box.className = 'selection-box';
    box.innerHTML = `
      <span class="selection-handle tl"></span>
      <span class="selection-handle tr"></span>
      <span class="selection-handle bl"></span>
      <span class="selection-handle br"></span>
    `;

    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.style.display = 'none';

    shadow.appendChild(surface);
    shadow.appendChild(banner);
    shadow.appendChild(box);
    shadow.appendChild(badge);

    const coordsEl = banner.querySelector('#coords');
    let dragging = false;
    let startX = 0;
    let startY = 0;

    function updateSelection(clientX, clientY) {
      const x = Math.round(Math.max(0, Math.min(startX, clientX)));
      const y = Math.round(Math.max(0, Math.min(startY, clientY)));
      const maxX = Math.min(window.innerWidth, Math.max(startX, clientX));
      const maxY = Math.min(window.innerHeight, Math.max(startY, clientY));
      const width = Math.round(Math.max(0, maxX - x));
      const height = Math.round(Math.max(0, maxY - y));

      surface.classList.remove('dimmed');
      box.style.display = 'block';
      box.style.left = `${x}px`;
      box.style.top = `${y}px`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;

      badge.style.display = 'block';
      badge.textContent = `X: ${x}, Y: ${y}  •  ${width} × ${height} px`;
      const badgeTop = y + height + 10 < window.innerHeight - 34 ? y + height + 10 : Math.max(8, y - 32);
      const badgeLeft = Math.min(window.innerWidth - 220, Math.max(8, x));
      badge.style.top = `${badgeTop}px`;
      badge.style.left = `${badgeLeft}px`;

      return { x, y, width, height };
    }

    function onMouseDown(e) {
      if (e.button !== 0) {
        cancelPicker();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      updateSelection(e.clientX, e.clientY);
    }

    function onMouseMove(e) {
      coordsEl.textContent = `${Math.round(e.clientX)}, ${Math.round(e.clientY)}`;
      if (!dragging) return;
      e.preventDefault();
      updateSelection(e.clientX, e.clientY);
    }

    function onMouseUp(e) {
      if (!dragging) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = false;
      const rect = updateSelection(e.clientX, e.clientY);
      removeExistingHost();
      if (rect.width >= 6 && rect.height >= 6) {
        chrome.runtime.sendMessage({
          type: 'SNAPLOOP_RECT_PICKED',
          rect: {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            dpr: window.devicePixelRatio || 1,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight
          }
        });
      } else {
        chrome.runtime.sendMessage({ type: 'SNAPLOOP_PICK_CANCELLED', reason: 'too_small' });
      }
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelPicker();
      }
    }

    function cancelPicker() {
      removeExistingHost();
      chrome.runtime.sendMessage({ type: 'SNAPLOOP_PICK_CANCELLED', picker: 'rectangle' });
    }

    surface.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('keydown', onKeyDown, true);

    activeCleanup = () => {
      surface.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', onMouseUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }

  function startClickPicker() {
    const { shadow } = createShadowOverlay();
    const surface = document.createElement('div');
    surface.className = 'surface';
    surface.style.background = 'rgba(10, 14, 20, 0.18)';

    const banner = document.createElement('div');
    banner.className = 'banner';
    banner.innerHTML = `<span class="banner-dot" style="background:#ff6b6b;box-shadow:0 0 8px #ff6b6b"></span><span>Click target button/position to automate &bull; Esc to cancel</span>`;

    const highlight = document.createElement('div');
    highlight.className = 'elem-highlight';

    const bullseye = document.createElement('div');
    bullseye.className = 'bullseye';

    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.style.display = 'none';

    shadow.appendChild(surface);
    shadow.appendChild(banner);
    shadow.appendChild(highlight);
    shadow.appendChild(bullseye);
    shadow.appendChild(badge);

    function onMouseMove(e) {
      const x = Math.round(e.clientX);
      const y = Math.round(e.clientY);

      bullseye.style.display = 'block';
      bullseye.style.left = `${x}px`;
      bullseye.style.top = `${y}px`;

      const target = deepElementFromPoint(x, y);
      const label = describeElement(target);
      if (target && typeof target.getBoundingClientRect === 'function') {
        const r = target.getBoundingClientRect();
        highlight.style.display = 'block';
        highlight.style.left = `${r.left}px`;
        highlight.style.top = `${r.top}px`;
        highlight.style.width = `${r.width}px`;
        highlight.style.height = `${r.height}px`;
      } else {
        highlight.style.display = 'none';
      }

      badge.style.display = 'block';
      badge.textContent = `X: ${x}, Y: ${y}  •  ${label}`;
      const left = Math.min(window.innerWidth - 260, Math.max(10, x + 18));
      const top = y + 22 < window.innerHeight - 36 ? y + 18 : Math.max(10, y - 36);
      badge.style.left = `${left}px`;
      badge.style.top = `${top}px`;
    }

    function onClick(e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button !== 0) {
        cancelPicker();
        return;
      }
      const x = Math.round(e.clientX);
      const y = Math.round(e.clientY);
      const target = deepElementFromPoint(x, y);
      const label = describeElement(target);
      removeExistingHost();
      chrome.runtime.sendMessage({
        type: 'SNAPLOOP_CLICK_PICKED',
        point: {
          x,
          y,
          label,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight
        }
      });
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelPicker();
      }
    }

    function cancelPicker() {
      removeExistingHost();
      chrome.runtime.sendMessage({ type: 'SNAPLOOP_PICK_CANCELLED', picker: 'click' });
    }

    window.addEventListener('mousemove', onMouseMove, true);
    surface.addEventListener('mousedown', onClick, true);
    window.addEventListener('keydown', onKeyDown, true);

    activeCleanup = () => {
      window.removeEventListener('mousemove', onMouseMove, true);
      surface.removeEventListener('mousedown', onClick, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }

  function showPreviewOverlay({ rect, point, durationMs = 1300 }) {
    const { host, shadow } = createShadowOverlay();
    host.style.pointerEvents = 'none';

    if (rect && rect.width > 0 && rect.height > 0) {
      const box = document.createElement('div');
      box.className = 'preview-rect';
      box.style.left = `${rect.x}px`;
      box.style.top = `${rect.y}px`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      shadow.appendChild(box);

      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.textContent = `Capture Region: ${rect.x}, ${rect.y} (${rect.width}×${rect.height})`;
      badge.style.left = `${Math.max(8, rect.x)}px`;
      badge.style.top = `${Math.max(8, rect.y - 30)}px`;
      shadow.appendChild(badge);
    }

    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      const bull = document.createElement('div');
      bull.className = 'bullseye';
      bull.style.display = 'block';
      bull.style.left = `${point.x}px`;
      bull.style.top = `${point.y}px`;
      shadow.appendChild(bull);

      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.textContent = `Click Target: (${point.x}, ${point.y})`;
      badge.style.left = `${Math.min(window.innerWidth - 200, Math.max(8, point.x + 18))}px`;
      badge.style.top = `${Math.max(8, point.y - 14)}px`;
      shadow.appendChild(badge);
    }

    previewTimer = setTimeout(() => {
      removeExistingHost();
    }, durationMs);
  }

  function simulateClickAt(x, y) {
    removeExistingHost();
    const inViewport = x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight;
    const target = deepElementFromPoint(x, y);
    if (!target) {
      return {
        ok: false,
        inViewport,
        error: `No element found at coordinates (${x}, ${y}). Viewport is ${window.innerWidth}x${window.innerHeight}.`
      };
    }

    const commonInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      screenX: (window.screenX || 0) + x,
      screenY: (window.screenY || 0) + y
    };

    try {
      target.dispatchEvent(new PointerEvent('pointerover', { ...commonInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      target.dispatchEvent(new MouseEvent('mouseover', commonInit));
      target.dispatchEvent(new PointerEvent('pointermove', { ...commonInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      target.dispatchEvent(new MouseEvent('mousemove', commonInit));
      target.dispatchEvent(new PointerEvent('pointerdown', { ...commonInit, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }));
      target.dispatchEvent(new MouseEvent('mousedown', { ...commonInit, button: 0, buttons: 1, detail: 1 }));

      if (typeof target.focus === 'function') {
        try {
          target.focus({ preventScroll: true });
        } catch (_) {}
      }

      target.dispatchEvent(new PointerEvent('pointerup', { ...commonInit, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0 }));
      target.dispatchEvent(new MouseEvent('mouseup', { ...commonInit, button: 0, buttons: 0, detail: 1 }));

      const nativeControl = target.closest
        ? target.closest('a[href], button, input, label, summary, select, [role="button"]')
        : null;

      if (nativeControl && typeof target.click === 'function') {
        // Fires 'click' once and triggers native browser activation (links, buttons, inputs)
        target.click();
      } else {
        // Preserves exact clientX/clientY on custom elements, canvases, and coordinate maps
        const clickEvent = new MouseEvent('click', {
          ...commonInit,
          button: 0,
          buttons: 0,
          detail: 1
        });
        target.dispatchEvent(clickEvent);
      }

      return {
        ok: true,
        inViewport,
        label: describeElement(target)
      };
    } catch (err) {
      return {
        ok: false,
        inViewport,
        error: err && err.message ? err.message : String(err)
      };
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') {
      return false;
    }

    switch (message.type) {
      case 'SNAPLOOP_PING':
        sendResponse({
          ok: true,
          dpr: window.devicePixelRatio || 1,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight
        });
        return false;

      case 'SNAPLOOP_START_RECT_PICKER':
        startRectanglePicker();
        sendResponse({ ok: true });
        return false;

      case 'SNAPLOOP_START_CLICK_PICKER':
        startClickPicker();
        sendResponse({ ok: true });
        return false;

      case 'SNAPLOOP_PREVIEW_OVERLAY':
        showPreviewOverlay({
          rect: message.rect || null,
          point: message.point || null,
          durationMs: message.durationMs || 1300
        });
        sendResponse({ ok: true });
        return false;

      case 'SNAPLOOP_CLEAR_OVERLAY':
        removeExistingHost();
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            sendResponse({ ok: true });
          });
        });
        return true;

      case 'SNAPLOOP_PERFORM_CLICK': {
        const result = simulateClickAt(Number(message.x), Number(message.y));
        sendResponse(result);
        return false;
      }

      default:
        return false;
    }
  });
})();
