// SnapLoop Content Script (v1.1.0)
// Interactive Rectangle Snipper, Smart Dynamic Button/Element Picker & Resolver, and Coordinate Clicker
(() => {
  if (window.__snaploopContentVersion === '1.1.0') {
    return;
  }
  window.__snaploopContentVersion = '1.1.0';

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
        border: 2px solid #3dd68c;
        background: rgba(61, 214, 140, 0.16);
        box-shadow: 0 0 16px rgba(61, 214, 140, 0.45);
        border-radius: 6px;
        pointer-events: none;
        display: none;
        transition: left 0.05s ease, top 0.05s ease, width 0.05s ease, height 0.05s ease;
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
      .preview-elem {
        position: fixed;
        border: 2.5px solid #3dd68c;
        background: rgba(61, 214, 140, 0.18);
        box-shadow: 0 0 20px rgba(61, 214, 140, 0.55);
        border-radius: 6px;
        pointer-events: none;
      }
    `;
    shadow.appendChild(style);
    (document.documentElement || document.body).appendChild(host);
    return { host, shadow };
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

  /**
   * Climbs out of inner SVG paths / icons / spans to find the actual clickable button or control.
   */
  function promoteToClickableControl(rawEl) {
    if (!rawEl || !rawEl.tagName) return null;

    // 1. Check standard semantic interactive controls first
    if (typeof rawEl.closest === 'function') {
      const semantic = rawEl.closest(
        'button, a[href], [role="button"], [role="link"], [role="tab"], [role="menuitem"], ' +
          'input[type="button"], input[type="submit"], input[type="reset"], summary'
      );
      if (semantic) return semantic;
    }

    // 2. If user hovered an SVG graphic child (<path>, <polyline>, <svg>, etc.), step up to its wrapper
    let curr = rawEl;
    if (curr instanceof SVGElement && typeof curr.closest === 'function') {
      const svgRoot = curr.closest('svg');
      if (svgRoot && svgRoot.parentElement) {
        curr = svgRoot.parentElement;
      }
    }

    // 3. Walk up a few levels looking for a compact styled clickable container (e.g. Tailwind div with cursor-pointer)
    let candidate = curr;
    for (let depth = 0; depth < 4 && candidate && candidate !== document.body && candidate !== document.documentElement; depth++) {
      const rect = candidate.getBoundingClientRect ? candidate.getBoundingClientRect() : null;
      const isCompact = rect && rect.width > 0 && rect.width <= 460 && rect.height > 0 && rect.height <= 180;
      const style = window.getComputedStyle(candidate);
      if (
        isCompact &&
        (style.cursor === 'pointer' ||
          candidate.hasAttribute('onclick') ||
          candidate.hasAttribute('tabindex') ||
          candidate.hasAttribute('data-testid'))
      ) {
        return candidate;
      }
      candidate = candidate.parentElement;
    }

    return curr;
  }

  function isStableId(id) {
    if (!id || typeof id !== 'string') return false;
    // Skip transient React/Radix/HeadlessUI auto-generated IDs like ":r1:", "headlessui-...", pure numbers
    if (id.includes(':') || /^\d+$/.test(id) || /^(radix|headlessui|mui|react-aria)-\d+/i.test(id)) {
      return false;
    }
    return /^[A-Za-z][A-Za-z0-9_-]{1,64}$/.test(id);
  }

  function getStableClasses(el) {
    if (!el || !el.classList) return [];
    return Array.from(el.classList).filter((cls) => {
      if (!cls || cls.length > 48) return false;
      // Exclude dynamic pseudo-state or ephemeral animation classes
      if (/^(is-active|active|hover|focus|focused|pressed|selected|open|disabled)$/i.test(cls)) return false;
      return true;
    });
  }

  function cssEscapeIdent(str) {
    if (window.CSS && typeof window.CSS.escape === 'function') {
      return window.CSS.escape(str);
    }
    return String(str).replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }

  /**
   * Extracts an SVG / icon signature so icon-only buttons like [<] vs [>] are 100% distinguishable
   * even when they share identical button classes and have zero text!
   */
  function extractIconSignature(el) {
    if (!el || !el.querySelectorAll) return '';
    const parts = [];

    const svgs = el.querySelectorAll('svg');
    svgs.forEach((svg) => {
      const svgClasses = getStableClasses(svg).join('.');
      if (svgClasses) parts.push(`svg.${svgClasses}`);
      const dataIcon = svg.getAttribute('data-icon') || svg.getAttribute('aria-label') || '';
      if (dataIcon) parts.push(`icon:${dataIcon}`);
      const transform = window.getComputedStyle(svg).transform;
      if (transform && transform !== 'none') parts.push(`tf:${transform}`);

      svg.querySelectorAll('path, polyline, polygon, line, use').forEach((shape) => {
        const d =
          shape.getAttribute('d') ||
          shape.getAttribute('points') ||
          shape.getAttribute('href') ||
          shape.getAttribute('xlink:href') ||
          '';
        if (d) {
          parts.push(`${shape.tagName.toLowerCase()}:${d.trim().slice(0, 120)}`);
        }
      });
    });

    el.querySelectorAll('i, span[class*="icon"], img').forEach((iconEl) => {
      const tag = iconEl.tagName.toLowerCase();
      if (tag === 'img') {
        const src = iconEl.getAttribute('alt') || iconEl.getAttribute('src') || '';
        if (src) parts.push(`img:${src.slice(-48)}`);
      } else {
        const cls = getStableClasses(iconEl).join('.');
        if (cls) parts.push(`${tag}.${cls}`);
      }
    });

    const selfTransform = window.getComputedStyle(el).transform;
    if (selfTransform && selfTransform !== 'none') {
      parts.push(`selftf:${selfTransform}`);
    }

    return parts.join('|');
  }

  function getCleanText(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 80);
  }

  function describeElement(el) {
    if (!el || !el.tagName) return 'page';
    const tag = el.tagName.toLowerCase();
    const aria = el.getAttribute('aria-label') || el.getAttribute('title') || '';
    const text = getCleanText(el);
    const label = text || aria;
    if (label) {
      return `<${tag}> "${label.slice(0, 28)}"`;
    }
    if (el.querySelector && el.querySelector('svg')) {
      return `<${tag}> (SVG Icon Button)`;
    }
    if (isStableId(el.id)) {
      return `<${tag}#${el.id.slice(0, 22)}>`;
    }
    const cls = getStableClasses(el).slice(0, 2).join('.');
    return cls ? `<${tag}.${cls}>` : `<${tag}>`;
  }

  /**
   * Builds a structural CSS selector WITHOUT fragile root-to-leaf absolute chains,
   * plus a relaxed selector for candidate discovery when sibling count changes dynamically.
   */
  function buildSelectors(el) {
    if (isStableId(el.id)) {
      const idSel = `#${cssEscapeIdent(el.id)}`;
      return { exactSelector: idSel, relaxedSelector: idSel };
    }

    const tag = el.tagName.toLowerCase();
    const testAttr = ['data-testid', 'data-cy', 'data-qa', 'data-action'].find((a) => el.getAttribute(a));
    if (testAttr) {
      const val = el.getAttribute(testAttr).replace(/"/g, '\\"');
      const attrSel = `${tag}[${testAttr}="${val}"]`;
      return { exactSelector: attrSel, relaxedSelector: attrSel };
    }

    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.length <= 60) {
      const val = ariaLabel.replace(/"/g, '\\"');
      const ariaSel = `${tag}[aria-label="${val}"]`;
      return { exactSelector: ariaSel, relaxedSelector: ariaSel };
    }

    const classes = getStableClasses(el).slice(0, 3);
    const selfRelaxed = classes.length > 0
      ? `${tag}.${classes.map(cssEscapeIdent).join('.')}`
      : tag;

    // Build a 3-level ancestor path
    const segments = [];
    let curr = el;
    for (let depth = 0; depth < 4 && curr && curr.nodeType === 1 && curr !== document.body && curr !== document.documentElement; depth++) {
      if (isStableId(curr.id)) {
        segments.unshift(`#${cssEscapeIdent(curr.id)}`);
        break;
      }
      const cTag = curr.tagName.toLowerCase();
      const cClasses = getStableClasses(curr).slice(0, 2);
      let seg = cClasses.length > 0
        ? `${cTag}.${cClasses.map(cssEscapeIdent).join('.')}`
        : cTag;

      if (curr.parentElement) {
        const sameTagSiblings = Array.from(curr.parentElement.children).filter(
          (sib) => sib.tagName === curr.tagName
        );
        if (sameTagSiblings.length > 1) {
          const idx = sameTagSiblings.indexOf(curr) + 1;
          seg += `:nth-of-type(${idx})`;
        }
      }
      segments.unshift(seg);
      curr = curr.parentElement;
    }

    return {
      exactSelector: segments.join(' > ') || selfRelaxed,
      relaxedSelector: selfRelaxed
    };
  }

  /**
   * Builds a rich multi-signal fingerprint of the picked button so SnapLoop can find it
   * even as its Y position, page height, or sibling buttons ([<] appearing/disappearing) change!
   */
  function buildElementFingerprint(el) {
    const rect = el.getBoundingClientRect();
    const { exactSelector, relaxedSelector } = buildSelectors(el);
    const centerX = Math.round(rect.left + rect.width / 2);
    const centerY = Math.round(rect.top + rect.height / 2);

    const attrs = {};
    for (const name of ['data-testid', 'data-cy', 'data-qa', 'data-action', 'aria-label', 'title', 'name', 'type', 'role']) {
      const val = el.getAttribute(name);
      if (val) attrs[name] = val;
    }

    return {
      tagName: el.tagName.toLowerCase(),
      id: isStableId(el.id) ? el.id : '',
      exactSelector,
      relaxedSelector,
      customSelector: '',
      classes: getStableClasses(el),
      text: getCleanText(el),
      iconSignature: extractIconSignature(el),
      attrs,
      label: describeElement(el),
      relX: window.innerWidth > 0 ? Number((centerX / window.innerWidth).toFixed(4)) : 0.5,
      lastX: centerX,
      lastY: centerY,
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    };
  }

  function isElementInteractable(el) {
    if (!el || !el.isConnected || el.id === HOST_ID) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width >= 4 && rect.height >= 4;
  }

  /**
   * Resolves the live DOM element matching a stored fingerprint at its CURRENT dynamic position.
   */
  function resolveDynamicElement(fp) {
    if (!fp) return null;

    // 1. If user entered an explicit custom CSS selector override, try it first
    if (fp.customSelector && fp.customSelector.trim()) {
      try {
        const customMatches = Array.from(document.querySelectorAll(fp.customSelector.trim())).filter(isElementInteractable);
        if (customMatches.length === 1) return customMatches[0];
        if (customMatches.length > 1) {
          return pickBestCandidate(customMatches, fp);
        }
      } catch (_) {}
    }

    // 2. Gather candidate elements from multiple strategies
    const candidateSet = new Set();
    const addQuery = (sel) => {
      if (!sel) return;
      try {
        document.querySelectorAll(sel).forEach((node) => {
          if (isElementInteractable(node)) candidateSet.add(node);
        });
      } catch (_) {}
    };

    if (fp.id) addQuery(`#${cssEscapeIdent(fp.id)}`);
    if (fp.attrs) {
      for (const key of ['data-testid', 'data-cy', 'data-qa', 'data-action', 'aria-label', 'title', 'name']) {
        if (fp.attrs[key]) {
          const val = String(fp.attrs[key]).replace(/"/g, '\\"');
          addQuery(`${fp.tagName || '*'}[${key}="${val}"]`);
        }
      }
    }
    addQuery(fp.exactSelector);
    addQuery(fp.relaxedSelector);

    // Fallback: query all matching tag elements if class names changed dynamically
    if (candidateSet.size === 0 && fp.tagName) {
      addQuery(fp.tagName);
    }

    if (candidateSet.size === 0) {
      return null;
    }

    return pickBestCandidate(Array.from(candidateSet), fp);
  }

  function pickBestCandidate(candidates, fp) {
    let exactEl = null;
    try {
      if (fp.exactSelector) exactEl = document.querySelector(fp.exactSelector);
    } catch (_) {}

    let best = null;
    let bestScore = -Infinity;

    for (const el of candidates) {
      let score = 0;

      // Stable ID or data-testid match
      if (fp.id && el.id === fp.id) score += 120;
      if (fp.attrs) {
        for (const key of ['data-testid', 'data-cy', 'data-qa', 'data-action']) {
          if (fp.attrs[key] && el.getAttribute(key) === fp.attrs[key]) score += 110;
        }
        if (fp.attrs['aria-label'] && el.getAttribute('aria-label') === fp.attrs['aria-label']) score += 95;
        if (fp.attrs.title && el.getAttribute('title') === fp.attrs.title) score += 80;
      }

      // SVG / Icon signature (crucial for distinguishing [<] vs [>] icon-only buttons!)
      const candIcon = extractIconSignature(el);
      if (fp.iconSignature) {
        if (candIcon === fp.iconSignature) {
          score += 100;
        } else if (candIcon && candIcon.includes(fp.iconSignature.slice(0, 35))) {
          score += 55;
        } else {
          // Penalize buttons with a DIFFERENT icon (e.g., chevron-left vs chevron-right!)
          score -= 75;
        }
      }

      // Text match
      const candText = getCleanText(el);
      if (fp.text) {
        if (candText === fp.text) {
          score += 85;
        } else if (candText && candText.toLowerCase() === fp.text.toLowerCase()) {
          score += 70;
        } else {
          score -= 40;
        }
      } else if (!candText) {
        // Both are icon-only buttons with empty text
        score += 15;
      }

      // Class overlap
      if (Array.isArray(fp.classes) && fp.classes.length > 0) {
        const candClasses = new Set(getStableClasses(el));
        let matched = 0;
        for (const c of fp.classes) {
          if (candClasses.has(c)) matched++;
        }
        score += Math.round((matched / fp.classes.length) * 40);
      }

      // Exact structural selector bonus (kept lower than icon/text so [<] appearing/disappearing won't hijack [>]!)
      if (exactEl === el) {
        score += 25;
      }

      // Horizontal X alignment & size similarity (Y is intentionally ignored since Y shifts dynamically!)
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const candRelX = window.innerWidth > 0 ? centerX / window.innerWidth : 0.5;
      const relXDiff = Math.abs(candRelX - (fp.relX ?? 0.5));
      if (relXDiff < 0.06) {
        score += 30;
      } else if (relXDiff < 0.15) {
        score += 12;
      } else {
        score -= Math.round(relXDiff * 40);
      }

      if (fp.width && fp.height) {
        const sizeDiff = Math.abs(rect.width - fp.width) + Math.abs(rect.height - fp.height);
        if (sizeDiff < 16) score += 15;
      }

      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }

    // Require a reasonable minimum confidence so we don't click an unrelated button if the target disappeared
    return bestScore >= 20 ? best : null;
  }

  // =========================================================================
  // Interactive Pickers
  // =========================================================================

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

  /**
   * Smart Dynamic Button / Element Picker — snaps to the interactive button under the cursor
   * and captures its multi-signal fingerprint so SnapLoop tracks it even as its position moves!
   */
  function startDynamicElementPicker() {
    const { shadow } = createShadowOverlay();
    const surface = document.createElement('div');
    surface.className = 'surface';
    surface.style.background = 'rgba(10, 14, 20, 0.14)';
    surface.style.cursor = 'pointer';

    const banner = document.createElement('div');
    banner.className = 'banner';
    banner.style.borderColor = 'rgba(61, 214, 140, 0.55)';
    banner.innerHTML = `<span class="banner-dot" style="background:#3dd68c;box-shadow:0 0 8px #3dd68c"></span><span>Click the button to track dynamically &bull; Esc to cancel</span>`;

    const highlight = document.createElement('div');
    highlight.className = 'elem-highlight';

    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.style.borderColor = 'rgba(61, 214, 140, 0.55)';
    badge.style.display = 'none';

    shadow.appendChild(surface);
    shadow.appendChild(banner);
    shadow.appendChild(highlight);
    shadow.appendChild(badge);

    let currentTarget = null;

    function onMouseMove(e) {
      const x = Math.round(e.clientX);
      const y = Math.round(e.clientY);
      const raw = deepElementFromPoint(x, y);
      const promoted = promoteToClickableControl(raw);
      currentTarget = promoted;

      if (promoted && typeof promoted.getBoundingClientRect === 'function') {
        const r = promoted.getBoundingClientRect();
        highlight.style.display = 'block';
        highlight.style.left = `${r.left - 2}px`;
        highlight.style.top = `${r.top - 2}px`;
        highlight.style.width = `${r.width + 4}px`;
        highlight.style.height = `${r.height + 4}px`;

        const label = describeElement(promoted);
        badge.style.display = 'block';
        badge.textContent = `Smart Button: ${label} (tracks dynamic position)`;
        const left = Math.min(window.innerWidth - 320, Math.max(10, r.left));
        const top = r.top > 42 ? r.top - 34 : Math.min(window.innerHeight - 36, r.bottom + 10);
        badge.style.left = `${left}px`;
        badge.style.top = `${top}px`;
      } else {
        highlight.style.display = 'none';
        badge.style.display = 'none';
      }
    }

    function onMouseDown(e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button !== 0) {
        cancelPicker();
        return;
      }
      const raw = deepElementFromPoint(Math.round(e.clientX), Math.round(e.clientY));
      const chosen = promoteToClickableControl(raw) || currentTarget;
      if (!chosen) {
        cancelPicker();
        return;
      }
      const fingerprint = buildElementFingerprint(chosen);
      removeExistingHost();
      chrome.runtime.sendMessage({
        type: 'SNAPLOOP_ELEMENT_PICKED',
        elementTarget: fingerprint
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
      chrome.runtime.sendMessage({ type: 'SNAPLOOP_PICK_CANCELLED', picker: 'element' });
    }

    window.addEventListener('mousemove', onMouseMove, true);
    surface.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('keydown', onKeyDown, true);

    activeCleanup = () => {
      window.removeEventListener('mousemove', onMouseMove, true);
      surface.removeEventListener('mousedown', onMouseDown, true);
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
    banner.innerHTML = `<span class="banner-dot" style="background:#ff6b6b;box-shadow:0 0 8px #ff6b6b"></span><span>Click fixed X, Y coordinates &bull; Esc to cancel</span>`;

    const bullseye = document.createElement('div');
    bullseye.className = 'bullseye';

    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.style.display = 'none';

    shadow.appendChild(surface);
    shadow.appendChild(banner);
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

      badge.style.display = 'block';
      badge.textContent = `Fixed X: ${x}, Y: ${y}  •  ${label}`;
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

  function showPreviewOverlay({ rect, point, elementTarget, durationMs = 1500 }) {
    removeExistingHost();
    let resolvedInfo = null;
    let resolvedBox = null;

    if (elementTarget) {
      const matched = resolveDynamicElement(elementTarget);
      if (!matched) {
        return { ok: false, error: 'Target button not found on the current page.' };
      }
      let r = matched.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) {
        matched.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        r = matched.getBoundingClientRect();
      }
      resolvedBox = r;
      resolvedInfo = {
        ok: true,
        x: Math.round(r.left + r.width / 2),
        y: Math.round(r.top + r.height / 2),
        label: describeElement(matched)
      };
    }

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

    if (resolvedBox && resolvedInfo) {
      const box = document.createElement('div');
      box.className = 'preview-elem';
      box.style.left = `${resolvedBox.left - 3}px`;
      box.style.top = `${resolvedBox.top - 3}px`;
      box.style.width = `${resolvedBox.width + 6}px`;
      box.style.height = `${resolvedBox.height + 6}px`;
      shadow.appendChild(box);

      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.style.borderColor = 'rgba(61, 214, 140, 0.65)';
      badge.textContent = `✓ Matched Button at (${resolvedInfo.x}, ${resolvedInfo.y}) • ${resolvedInfo.label}`;
      const left = Math.min(window.innerWidth - 310, Math.max(8, resolvedBox.left));
      const top = resolvedBox.top > 38 ? resolvedBox.top - 32 : Math.min(window.innerHeight - 34, resolvedBox.bottom + 8);
      badge.style.left = `${left}px`;
      badge.style.top = `${top}px`;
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
      badge.textContent = `Fixed Click: (${point.x}, ${point.y})`;
      badge.style.left = `${Math.min(window.innerWidth - 200, Math.max(8, point.x + 18))}px`;
      badge.style.top = `${Math.max(8, point.y - 14)}px`;
      shadow.appendChild(badge);
    }

    previewTimer = setTimeout(() => {
      removeExistingHost();
    }, durationMs);

    return resolvedInfo || { ok: true };
  }

  function dispatchRealisticClickOnElement(target, x, y) {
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

    if (typeof target.click === 'function') {
      target.click();
    } else {
      target.dispatchEvent(
        new MouseEvent('click', {
          ...commonInit,
          button: 0,
          buttons: 0,
          detail: 1
        })
      );
    }
  }

  function simulateDynamicElementClick(elementTarget) {
    removeExistingHost();
    const matched = resolveDynamicElement(elementTarget);
    if (!matched) {
      return {
        ok: false,
        notFound: true,
        error: 'Target button is no longer visible or enabled on the page.'
      };
    }

    let rect = matched.getBoundingClientRect();
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);

    try {
      dispatchRealisticClickOnElement(matched, cx, cy);
      return {
        ok: true,
        x: cx,
        y: cy,
        label: describeElement(matched)
      };
    } catch (err) {
      return {
        ok: false,
        error: err && err.message ? err.message : String(err)
      };
    }
  }

  function simulateClickAt(x, y) {
    removeExistingHost();
    const inViewport = x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight;
    const raw = deepElementFromPoint(x, y);
    const target = promoteToClickableControl(raw) || raw;
    if (!target) {
      return {
        ok: false,
        inViewport,
        error: `No element found at coordinates (${x}, ${y}). Viewport is ${window.innerWidth}x${window.innerHeight}.`
      };
    }

    try {
      dispatchRealisticClickOnElement(target, x, y);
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
          version: '1.1.0',
          dpr: window.devicePixelRatio || 1,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight
        });
        return false;

      case 'SNAPLOOP_START_RECT_PICKER':
        startRectanglePicker();
        sendResponse({ ok: true });
        return false;

      case 'SNAPLOOP_START_ELEMENT_PICKER':
        startDynamicElementPicker();
        sendResponse({ ok: true });
        return false;

      case 'SNAPLOOP_START_CLICK_PICKER':
        startClickPicker();
        sendResponse({ ok: true });
        return false;

      case 'SNAPLOOP_PREVIEW_OVERLAY': {
        const res = showPreviewOverlay({
          rect: message.rect || null,
          point: message.point || null,
          elementTarget: message.elementTarget || null,
          durationMs: message.durationMs || 1500
        });
        sendResponse(res);
        return false;
      }

      case 'SNAPLOOP_CLEAR_OVERLAY':
        removeExistingHost();
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            sendResponse({ ok: true });
          });
        });
        return true;

      case 'SNAPLOOP_PERFORM_CLICK': {
        if (message.targetMode === 'element' && message.elementTarget) {
          sendResponse(simulateDynamicElementClick(message.elementTarget));
        } else {
          sendResponse(simulateClickAt(Number(message.x), Number(message.y)));
        }
        return false;
      }

      default:
        return false;
    }
  });
})();
