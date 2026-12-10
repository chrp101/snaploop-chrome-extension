// SnapLoop Controller (v1.1.0) — Side Panel & Popout Studio
// Supports Smart Dynamic Button Tracking (moving positions), Fixed Coordinates,
// Rectangle / Tab / Full-Screen captures, automated loops, and PDF/PNG/JPG exports.

(() => {
  const DEFAULT_SETTINGS = {
    captureMode: 'rectangle', // 'rectangle' | 'tab' | 'fullscreen'
    rect: { x: 100, y: 100, width: 600, height: 400, dpr: 1, viewportWidth: 1280, viewportHeight: 720 },
    clickTargetMode: 'element', // 'element' | 'coordinates'
    elementTarget: null,
    clickPoint: { x: 500, y: 300, label: 'manual coordinates' },
    loopCount: 5,
    loopDelay: 1000,
    sequenceOrder: 'snap_then_click', // 'snap_then_click' | 'click_then_snap'
    outputFormat: 'pdf', // 'pdf' | 'png' | 'jpg'
    filenamePrefix: 'snaploop-capture',
    autoSave: true
  };

  let settings = structuredClone(DEFAULT_SETTINGS);
  let capturedFrames = [];
  let screenStream = null;
  let isLoopRunning = false;
  let stopRequested = false;
  let lastTabCaptureTime = 0;

  // DOM References
  const el = {
    popoutBtn: document.getElementById('popoutBtn'),
    singleSnapBtn: document.getElementById('singleSnapBtn'),
    modeItems: Array.from(document.querySelectorAll('.mode-item')),
    rectSettingsPanel: document.getElementById('rectSettingsPanel'),
    tabSettingsPanel: document.getElementById('tabSettingsPanel'),
    fullscreenSettingsPanel: document.getElementById('fullscreenSettingsPanel'),
    pickRectBtn: document.getElementById('pickRectBtn'),
    previewRectBtn: document.getElementById('previewRectBtn'),
    rectX: document.getElementById('rectX'),
    rectY: document.getElementById('rectY'),
    rectW: document.getElementById('rectW'),
    rectH: document.getElementById('rectH'),
    screenStreamStatus: document.getElementById('screenStreamStatus'),
    connectScreenBtn: document.getElementById('connectScreenBtn'),
    loopPresets: Array.from(document.querySelectorAll('.loop-preset')),
    targetTabs: Array.from(document.querySelectorAll('.target-tab')),
    elementTargetPanel: document.getElementById('elementTargetPanel'),
    coordsTargetPanel: document.getElementById('coordsTargetPanel'),
    pickElementBtn: document.getElementById('pickElementBtn'),
    previewElementBtn: document.getElementById('previewElementBtn'),
    selectedElementBox: document.getElementById('selectedElementBox'),
    selectedElementLabel: document.getElementById('selectedElementLabel'),
    customSelectorInput: document.getElementById('customSelectorInput'),
    pickClickBtn: document.getElementById('pickClickBtn'),
    previewClickBtn: document.getElementById('previewClickBtn'),
    clickX: document.getElementById('clickX'),
    clickY: document.getElementById('clickY'),
    clickTargetLabel: document.getElementById('clickTargetLabel'),
    loopCount: document.getElementById('loopCount'),
    loopDelay: document.getElementById('loopDelay'),
    sequenceOrder: document.getElementById('sequenceOrder'),
    playLoopBtn: document.getElementById('playLoopBtn'),
    stopLoopBtn: document.getElementById('stopLoopBtn'),
    progressWrap: document.getElementById('progressWrap'),
    progressText: document.getElementById('progressText'),
    progressPercent: document.getElementById('progressPercent'),
    progressBar: document.getElementById('progressBar'),
    formatBtns: Array.from(document.querySelectorAll('.format-btn')),
    filenamePrefix: document.getElementById('filenamePrefix'),
    autoSaveToggle: document.getElementById('autoSaveToggle'),
    exportNowBtn: document.getElementById('exportNowBtn'),
    clearCapturesBtn: document.getElementById('clearCapturesBtn'),
    captureCountBtn: document.getElementById('captureCountBtn'),
    activeFormatLabel: document.getElementById('activeFormatLabel'),
    statusBanner: document.getElementById('statusBanner'),
    galleryCount: document.getElementById('galleryCount'),
    galleryList: document.getElementById('galleryList'),
    screenVideo: document.getElementById('screenVideo')
  };

  if (new URLSearchParams(window.location.search).get('popout') === '1') {
    el.popoutBtn.classList.add('hidden');
  }

  function setStatus(text, level = 'info') {
    el.statusBanner.textContent = text;
    el.statusBanner.classList.remove('error', 'success');
    if (level === 'error') el.statusBanner.classList.add('error');
    if (level === 'success') el.statusBanner.classList.add('success');
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function interruptibleWait(totalMs) {
    const step = 100;
    let elapsed = 0;
    while (elapsed < totalMs && !stopRequested) {
      const chunk = Math.min(step, totalMs - elapsed);
      await sleep(chunk);
      elapsed += chunk;
    }
  }

  function timestampSlug() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return (
      `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
      `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    );
  }

  function sanitizeFilenamePrefix(raw) {
    const cleaned = (raw || 'snaploop-capture')
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
      .replace(/\s+/g, '-');
    return cleaned || 'snaploop-capture';
  }

  // Persist & Sync Settings
  async function loadSettings() {
    const stored = await chrome.storage.local.get(['snaploopSettings']);
    if (stored && stored.snaploopSettings) {
      settings = {
        ...structuredClone(DEFAULT_SETTINGS),
        ...stored.snaploopSettings,
        rect: { ...DEFAULT_SETTINGS.rect, ...(stored.snaploopSettings.rect || {}) },
        clickPoint: { ...DEFAULT_SETTINGS.clickPoint, ...(stored.snaploopSettings.clickPoint || {}) }
      };
      // Ensure upgraded users without clickTargetMode default to 'element'
      if (!stored.snaploopSettings.clickTargetMode) {
        settings.clickTargetMode = 'element';
      }
    }
    renderSettingsToUI();
  }

  async function saveSettings() {
    await chrome.storage.local.set({ snaploopSettings: settings });
  }

  function renderSettingsToUI() {
    // Capture Mode
    el.modeItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === settings.captureMode);
    });
    el.rectSettingsPanel.classList.toggle('hidden', settings.captureMode !== 'rectangle');
    el.tabSettingsPanel.classList.toggle('hidden', settings.captureMode !== 'tab');
    el.fullscreenSettingsPanel.classList.toggle('hidden', settings.captureMode !== 'fullscreen');

    // Rectangle Inputs
    el.rectX.value = Math.round(settings.rect.x);
    el.rectY.value = Math.round(settings.rect.y);
    el.rectW.value = Math.round(settings.rect.width);
    el.rectH.value = Math.round(settings.rect.height);

    // Click Target Mode Tabs (Dynamic Button vs Fixed Coords)
    const tMode = settings.clickTargetMode === 'coordinates' ? 'coordinates' : 'element';
    el.targetTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.targetMode === tMode);
    });
    el.elementTargetPanel.classList.toggle('hidden', tMode !== 'element');
    el.coordsTargetPanel.classList.toggle('hidden', tMode !== 'coordinates');

    // Dynamic Button Summary
    if (settings.elementTarget && (settings.elementTarget.label || settings.elementTarget.customSelector)) {
      el.selectedElementBox.classList.remove('empty');
      const lbl = settings.elementTarget.label || 'Custom CSS Selector';
      el.selectedElementLabel.textContent = `Tracking: ${lbl}`;
      el.customSelectorInput.value =
        settings.elementTarget.customSelector || settings.elementTarget.exactSelector || '';
    } else {
      el.selectedElementBox.classList.add('empty');
      el.selectedElementLabel.textContent = 'No button selected yet — click "Pick Button"';
      el.customSelectorInput.value = '';
    }

    // Fixed Click Point Inputs
    el.clickX.value = Math.round(settings.clickPoint.x);
    el.clickY.value = Math.round(settings.clickPoint.y);
    const labelStr = settings.clickPoint.label ? ` • ${settings.clickPoint.label}` : '';
    el.clickTargetLabel.textContent = `Target: (${Math.round(settings.clickPoint.x)}, ${Math.round(settings.clickPoint.y)})${labelStr}`;

    // Loop Settings
    el.loopCount.value = settings.loopCount;
    el.loopDelay.value = settings.loopDelay;
    el.sequenceOrder.value = settings.sequenceOrder;
    el.loopPresets.forEach((chip) => {
      chip.classList.toggle('active', Number(chip.dataset.loops) === Number(settings.loopCount));
    });

    // Export Format
    el.formatBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.format === settings.outputFormat);
    });
    el.activeFormatLabel.textContent = settings.outputFormat.toUpperCase();
    el.filenamePrefix.value = settings.filenamePrefix;
    el.autoSaveToggle.checked = Boolean(settings.autoSave);
  }

  // Target Web Tab Discovery
  async function getTargetWebTab() {
    let win = null;
    try {
      win = await chrome.windows.getLastFocused({ populate: true, windowTypes: ['normal'] });
    } catch (_) {}

    let tab = win && Array.isArray(win.tabs) ? win.tabs.find((t) => t.active) : null;
    if (!tab) {
      const tabs = await chrome.tabs.query({ active: true, windowType: 'normal' });
      tab = tabs[0] || null;
    }

    if (!tab || !tab.id) {
      throw new Error('No active Chrome browser tab found.');
    }

    const url = tab.url || '';
    if (
      url.startsWith('chrome://') ||
      url.startsWith('edge://') ||
      url.startsWith('chrome-extension://') ||
      url.startsWith('about:') ||
      url.includes('chromewebstore.google.com')
    ) {
      throw new Error('Chrome restricts extensions on internal browser pages. Switch to any regular website tab first.');
    }

    return tab;
  }

  async function waitForTabComplete(tabId, timeoutMs = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab && tab.status === 'complete') {
          return tab;
        }
      } catch (_) {
        break;
      }
      await sleep(150);
    }
    return chrome.tabs.get(tabId);
  }

  async function ensureContentScript(tabId) {
    try {
      const ping = await chrome.tabs.sendMessage(tabId, { type: 'SNAPLOOP_PING' });
      if (ping && ping.ok && ping.version === '1.1.0') return ping;
    } catch (_) {}

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });

    const pingAfter = await chrome.tabs.sendMessage(tabId, { type: 'SNAPLOOP_PING' });
    return pingAfter || { ok: true, version: '1.1.0', dpr: 1, viewportWidth: 1280, viewportHeight: 720 };
  }

  async function clearTabOverlays(tabId) {
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'SNAPLOOP_CLEAR_OVERLAY' });
    } catch (_) {}
  }

  // Full Screen Stream Management
  function isScreenStreamActive() {
    if (!screenStream) return false;
    const tracks = screenStream.getVideoTracks();
    return tracks.length > 0 && tracks[0].readyState === 'live';
  }

  function updateScreenStreamBadge() {
    if (isScreenStreamActive()) {
      const track = screenStream.getVideoTracks()[0];
      const s = track.getSettings ? track.getSettings() : {};
      const res = s.width && s.height ? ` (${s.width}×${s.height})` : '';
      el.screenStreamStatus.textContent = `Screen ready${res}`;
      el.screenStreamStatus.classList.remove('disconnected');
      el.screenStreamStatus.classList.add('connected');
      el.connectScreenBtn.textContent = 'Change Screen';
    } else {
      el.screenStreamStatus.textContent = 'Screen not connected';
      el.screenStreamStatus.classList.add('disconnected');
      el.screenStreamStatus.classList.remove('connected');
      el.connectScreenBtn.textContent = 'Select Screen';
    }
  }

  async function connectScreenStream() {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      screenStream = null;
    }

    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'monitor',
          cursor: 'always'
        },
        audio: false
      });

      el.screenVideo.srcObject = screenStream;
      await el.screenVideo.play();

      const [videoTrack] = screenStream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          screenStream = null;
          updateScreenStreamBadge();
          setStatus('Full screen sharing stopped.', 'info');
        });
      }

      let tries = 0;
      while ((el.screenVideo.videoWidth === 0 || el.screenVideo.readyState < 2) && tries < 25) {
        await sleep(80);
        tries++;
      }

      updateScreenStreamBadge();
      setStatus('Full screen display connected and ready for capture.', 'success');
      return true;
    } catch (_) {
      screenStream = null;
      updateScreenStreamBadge();
      throw new Error('Full screen permission was cancelled or denied.');
    }
  }

  // Image Helpers & Rate-Limit-Safe Tab Capture
  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode screenshot image.'));
      img.src = dataUrl;
    });
  }

  async function captureVisibleTabSafe(windowId) {
    const minIntervalMs = 560;
    const elapsed = Date.now() - lastTabCaptureTime;
    if (elapsed < minIntervalMs) {
      await sleep(minIntervalMs - elapsed);
    }

    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
        lastTabCaptureTime = Date.now();
        return dataUrl;
      } catch (err) {
        lastErr = err;
        await sleep(600);
      }
    }
    throw new Error(lastErr && lastErr.message ? lastErr.message : 'Tab capture failed.');
  }

  async function captureSingleFrame(mode) {
    if (mode === 'fullscreen') {
      if (!isScreenStreamActive()) {
        await connectScreenStream();
        await sleep(350);
      }
      const vw = el.screenVideo.videoWidth;
      const vh = el.screenVideo.videoHeight;
      if (!vw || !vh) {
        throw new Error('Full screen video stream has no active video frame.');
      }
      const canvas = document.createElement('canvas');
      canvas.width = vw;
      canvas.height = vh;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(el.screenVideo, 0, 0, vw, vh);
      return {
        id: crypto.randomUUID(),
        dataUrl: canvas.toDataURL('image/png'),
        width: vw,
        height: vh,
        mode: 'fullscreen',
        capturedAt: Date.now()
      };
    }

    const tab = await getTargetWebTab();
    await clearTabOverlays(tab.id);
    const fullTabDataUrl = await captureVisibleTabSafe(tab.windowId);
    const img = await loadImage(fullTabDataUrl);

    if (mode === 'tab') {
      return {
        id: crypto.randomUUID(),
        dataUrl: fullTabDataUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
        mode: 'tab',
        capturedAt: Date.now()
      };
    }

    let viewportWidth = settings.rect.viewportWidth || 0;
    let viewportHeight = settings.rect.viewportHeight || 0;
    try {
      const ping = await ensureContentScript(tab.id);
      if (ping && ping.viewportWidth && ping.viewportHeight) {
        viewportWidth = ping.viewportWidth;
        viewportHeight = ping.viewportHeight;
      }
    } catch (_) {}

    const scaleX = viewportWidth > 0 ? img.naturalWidth / viewportWidth : (settings.rect.dpr || 1);
    const scaleY = viewportHeight > 0 ? img.naturalHeight / viewportHeight : scaleX;

    const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.round(settings.rect.x * scaleX)));
    const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.round(settings.rect.y * scaleY)));
    const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(settings.rect.width * scaleX)));
    const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(settings.rect.height * scaleY)));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    return {
      id: crypto.randomUUID(),
      dataUrl: canvas.toDataURL('image/png'),
      width: sw,
      height: sh,
      mode: 'rectangle',
      capturedAt: Date.now()
    };
  }

  // Gallery Management
  function updateGalleryUI() {
    const count = capturedFrames.length;
    el.galleryCount.textContent = String(count);
    el.captureCountBtn.textContent = String(count);
    el.exportNowBtn.disabled = count === 0 || isLoopRunning;
    el.clearCapturesBtn.disabled = count === 0 || isLoopRunning;

    if (count === 0) {
      el.galleryList.innerHTML = '<div class="empty-gallery">Screenshots taken via New Snapshot or Play Loop appear here.</div>';
      return;
    }

    el.galleryList.innerHTML = '';
    capturedFrames.forEach((frame, idx) => {
      const card = document.createElement('div');
      card.className = 'frame-item';
      card.innerHTML = `
        <div class="frame-thumb-wrap">
          <span class="frame-index">#${idx + 1}</span>
          <img class="frame-thumb" src="${frame.dataUrl}" alt="Frame ${idx + 1}" />
        </div>
        <div class="frame-meta">
          <span>${frame.width}×${frame.height}</span>
          <div class="frame-actions">
            <button type="button" class="frame-btn" data-action="save-single" data-id="${frame.id}" title="Save this frame">Save</button>
            <button type="button" class="frame-btn" data-action="remove" data-id="${frame.id}" title="Remove frame">&times;</button>
          </div>
        </div>
      `;
      el.galleryList.appendChild(card);
    });
  }

  // Exporters: PDF, PNG, JPG
  async function convertPngDataUrlToJpgDataUrl(pngDataUrl, quality = 0.92) {
    const img = await loadImage(pngDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/jpeg', quality);
  }

  function downloadUrl(url, filename) {
    return new Promise((resolve, reject) => {
      chrome.downloads.download(
        {
          url,
          filename,
          saveAs: false,
          conflictAction: 'uniquify'
        },
        (downloadId) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(downloadId);
          }
        }
      );
    });
  }

  async function exportFrames(framesToExport, format) {
    if (!framesToExport || framesToExport.length === 0) {
      setStatus('No captured screenshots to save.', 'error');
      return;
    }

    const prefix = sanitizeFilenamePrefix(settings.filenamePrefix);
    const stamp = timestampSlug();

    if (format === 'pdf') {
      setStatus(`Building ${framesToExport.length}-page PDF document...`, 'info');
      const pdfBlob = await window.SnapLoopPdfBuilder.buildPdfFromFrames(framesToExport);
      const blobUrl = URL.createObjectURL(pdfBlob);
      const filename = `SnapLoop/${prefix}-${stamp}.pdf`;
      try {
        await downloadUrl(blobUrl, filename);
        setStatus(`Saved ${framesToExport.length}-page PDF: ${filename}`, 'success');
      } finally {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      }
      return;
    }

    const ext = format === 'jpg' ? 'jpg' : 'png';
    setStatus(`Saving ${framesToExport.length} ${ext.toUpperCase()} file(s)...`, 'info');

    for (let i = 0; i < framesToExport.length; i++) {
      const frame = framesToExport[i];
      const url = format === 'jpg'
        ? await convertPngDataUrlToJpgDataUrl(frame.dataUrl, 0.92)
        : frame.dataUrl;

      const suffix = framesToExport.length > 1 ? `-${String(i + 1).padStart(3, '0')}` : '';
      const filename = `SnapLoop/${prefix}-${stamp}${suffix}.${ext}`;
      await downloadUrl(url, filename);
    }

    setStatus(`Saved ${framesToExport.length} ${ext.toUpperCase()} file(s) to Downloads/SnapLoop.`, 'success');
  }

  function syncInputsToSettings() {
    settings.rect.x = Math.max(0, Number(el.rectX.value) || 0);
    settings.rect.y = Math.max(0, Number(el.rectY.value) || 0);
    settings.rect.width = Math.max(10, Number(el.rectW.value) || 100);
    settings.rect.height = Math.max(10, Number(el.rectH.value) || 100);
    settings.clickPoint.x = Math.max(0, Number(el.clickX.value) || 0);
    settings.clickPoint.y = Math.max(0, Number(el.clickY.value) || 0);
    settings.loopCount = Math.max(1, Math.min(999, Number(el.loopCount.value) || 1));
    settings.loopDelay = Math.max(250, Math.min(60000, Number(el.loopDelay.value) || 1000));
    settings.sequenceOrder = el.sequenceOrder.value;
    settings.filenamePrefix = sanitizeFilenamePrefix(el.filenamePrefix.value);
    settings.autoSave = el.autoSaveToggle.checked;

    const customSel = el.customSelectorInput.value.trim();
    if (settings.elementTarget) {
      // Only set customSelector override if user edited away from the auto-detected exactSelector
      if (customSel && customSel !== settings.elementTarget.exactSelector) {
        settings.elementTarget.customSelector = customSel;
      } else if (!customSel) {
        settings.elementTarget.customSelector = '';
      }
    } else if (customSel) {
      settings.elementTarget = {
        tagName: '',
        exactSelector: customSel,
        relaxedSelector: customSel,
        customSelector: customSel,
        label: customSel
      };
    }
  }

  // Single Snapshot Handler
  async function handleSingleSnapshot() {
    if (isLoopRunning) return;
    syncInputsToSettings();
    saveSettings();
    try {
      setStatus(`Capturing ${settings.captureMode} snapshot...`, 'info');
      const frame = await captureSingleFrame(settings.captureMode);
      capturedFrames.push(frame);
      updateGalleryUI();

      if (settings.autoSave) {
        await exportFrames([frame], settings.outputFormat);
      } else {
        setStatus(`Captured snapshot #${capturedFrames.length} (${frame.width}×${frame.height}).`, 'success');
      }
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  }

  // Automation Loop Runner
  function setLoopRunningUI(running, currentIter = 0, totalIter = 1) {
    isLoopRunning = running;
    el.playLoopBtn.classList.toggle('hidden', running);
    el.stopLoopBtn.classList.toggle('hidden', !running);
    el.progressWrap.classList.toggle('hidden', !running);
    el.singleSnapBtn.disabled = running;
    el.exportNowBtn.disabled = running || capturedFrames.length === 0;
    el.clearCapturesBtn.disabled = running || capturedFrames.length === 0;

    if (running) {
      const pct = Math.min(100, Math.round((currentIter / totalIter) * 100));
      el.progressText.textContent = `Iteration ${currentIter} / ${totalIter}`;
      el.progressPercent.textContent = `${pct}%`;
      el.progressBar.style.width = `${pct}%`;
    }
  }

  async function performAutomatedClickOnActiveTab() {
    const tab = await getTargetWebTab();
    await waitForTabComplete(tab.id);
    await ensureContentScript(tab.id);

    if (settings.clickTargetMode === 'element') {
      const res = await chrome.tabs.sendMessage(tab.id, {
        type: 'SNAPLOOP_PERFORM_CLICK',
        targetMode: 'element',
        elementTarget: settings.elementTarget
      });
      if (!res || !res.ok) {
        const err = new Error((res && res.error) || 'Target button could not be located on the page.');
        err.notFound = Boolean(res && res.notFound);
        throw err;
      }
      return { tabId: tab.id, label: res.label, x: res.x, y: res.y };
    }

    const res = await chrome.tabs.sendMessage(tab.id, {
      type: 'SNAPLOOP_PERFORM_CLICK',
      targetMode: 'coordinates',
      x: settings.clickPoint.x,
      y: settings.clickPoint.y
    });
    if (!res || !res.ok) {
      throw new Error((res && res.error) || `Could not click at (${settings.clickPoint.x}, ${settings.clickPoint.y}).`);
    }
    return { tabId: tab.id, label: res.label, x: settings.clickPoint.x, y: settings.clickPoint.y };
  }

  async function runAutomationLoop() {
    if (isLoopRunning) return;
    syncInputsToSettings();
    saveSettings();

    if (settings.clickTargetMode === 'element' && !settings.elementTarget) {
      setStatus('Click "Pick Button" first to select the dynamic button you want to automate.', 'error');
      return;
    }

    const total = Math.max(1, Math.min(999, Number(settings.loopCount) || 1));
    const delayMs = Math.max(250, Number(settings.loopDelay) || 1000);
    const order = settings.sequenceOrder;
    const mode = settings.captureMode;

    stopRequested = false;
    const runFrames = [];
    let endedBecauseButtonGone = false;

    try {
      await getTargetWebTab();

      if (mode === 'fullscreen' && !isScreenStreamActive()) {
        setStatus('Select the screen to capture for the automation loop...', 'info');
        await connectScreenStream();
        await sleep(400);
      }

      setLoopRunningUI(true, 0, total);

      for (let i = 1; i <= total; i++) {
        if (stopRequested) break;
        setLoopRunningUI(true, i, total);

        if (order === 'click_then_snap') {
          setStatus(`Loop ${i}/${total}: Locating & clicking target button...`, 'info');
          let clickInfo;
          try {
            clickInfo = await performAutomatedClickOnActiveTab();
          } catch (clickErr) {
            if (clickErr.notFound && runFrames.length > 0) {
              endedBecauseButtonGone = true;
              break;
            }
            throw clickErr;
          }

          setStatus(`Loop ${i}/${total}: Clicked at live position (${clickInfo.x}, ${clickInfo.y}) — waiting...`, 'info');
          await interruptibleWait(delayMs);
          if (stopRequested) break;

          await waitForTabComplete(clickInfo.tabId);
          setStatus(`Loop ${i}/${total}: Capturing ${mode} screenshot...`, 'info');
          const frame = await captureSingleFrame(mode);
          capturedFrames.push(frame);
          runFrames.push(frame);
          updateGalleryUI();
        } else {
          // snap_then_click: Capture current view first, then locate & click dynamic button
          setStatus(`Loop ${i}/${total}: Capturing ${mode} screenshot...`, 'info');
          const frame = await captureSingleFrame(mode);
          capturedFrames.push(frame);
          runFrames.push(frame);
          updateGalleryUI();

          if (stopRequested) break;

          if (i < total) {
            setStatus(`Loop ${i}/${total}: Locating & clicking target button...`, 'info');
            try {
              const clickInfo = await performAutomatedClickOnActiveTab();
              setStatus(`Loop ${i}/${total}: Clicked at live position (${clickInfo.x}, ${clickInfo.y}) — waiting...`, 'info');
              await interruptibleWait(delayMs);
              await waitForTabComplete(clickInfo.tabId);
            } catch (clickErr) {
              if (clickErr.notFound) {
                endedBecauseButtonGone = true;
                break;
              }
              throw clickErr;
            }
          }
        }
      }

      setLoopRunningUI(false);

      if (runFrames.length === 0) {
        setStatus('Loop stopped before any screenshots were captured.', 'info');
        return;
      }

      if (settings.autoSave) {
        await exportFrames(runFrames, settings.outputFormat);
        if (endedBecauseButtonGone) {
          setStatus(
            `Target button reached end after ${runFrames.length} page(s) — saved ${runFrames.length} captured screenshot(s) automatically.`,
            'success'
          );
        }
      } else {
        setStatus(
          `Loop finished (${runFrames.length} screenshot${runFrames.length > 1 ? 's' : ''}). Click Save Captured to export.`,
          'success'
        );
      }
    } catch (err) {
      setLoopRunningUI(false);
      setStatus(`Loop error: ${err.message || String(err)}`, 'error');
    }
  }

  // Event Listeners
  el.popoutBtn.addEventListener('click', () => {
    chrome.windows.create({
      url: chrome.runtime.getURL('sidepanel.html?popout=1'),
      type: 'popup',
      width: 390,
      height: 800
    });
  });

  el.singleSnapBtn.addEventListener('click', handleSingleSnapshot);

  el.modeItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.captureMode = btn.dataset.mode;
      renderSettingsToUI();
      saveSettings();
    });
  });

  // Switch between Dynamic Button and Fixed X, Y Coordinates
  el.targetTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      settings.clickTargetMode = tab.dataset.targetMode;
      renderSettingsToUI();
      saveSettings();
    });
  });

  // Coordinate & Selector inputs
  function bindInputs() {
    const syncRect = () => {
      settings.rect.x = Math.max(0, Number(el.rectX.value) || 0);
      settings.rect.y = Math.max(0, Number(el.rectY.value) || 0);
      settings.rect.width = Math.max(10, Number(el.rectW.value) || 100);
      settings.rect.height = Math.max(10, Number(el.rectH.value) || 100);
      saveSettings();
    };
    [el.rectX, el.rectY, el.rectW, el.rectH].forEach((inp) => {
      inp.addEventListener('input', syncRect);
      inp.addEventListener('change', syncRect);
    });

    const syncClick = () => {
      settings.clickPoint.x = Math.max(0, Number(el.clickX.value) || 0);
      settings.clickPoint.y = Math.max(0, Number(el.clickY.value) || 0);
      settings.clickPoint.label = 'manual coordinates';
      el.clickTargetLabel.textContent = `Target: (${Math.round(settings.clickPoint.x)}, ${Math.round(settings.clickPoint.y)}) • manual coordinates`;
      saveSettings();
    };
    [el.clickX, el.clickY].forEach((inp) => {
      inp.addEventListener('input', syncClick);
      inp.addEventListener('change', syncClick);
    });

    el.customSelectorInput.addEventListener('change', () => {
      syncInputsToSettings();
      renderSettingsToUI();
      saveSettings();
    });
  }
  bindInputs();

  // Interactive Pickers & Previews on Webpage
  el.pickRectBtn.addEventListener('click', async () => {
    try {
      const tab = await getTargetWebTab();
      await ensureContentScript(tab.id);
      await chrome.tabs.sendMessage(tab.id, { type: 'SNAPLOOP_START_RECT_PICKER' });
      setStatus('Drag a rectangle on the active webpage to set capture coordinates...', 'info');
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  el.previewRectBtn.addEventListener('click', async () => {
    try {
      const tab = await getTargetWebTab();
      await ensureContentScript(tab.id);
      await chrome.tabs.sendMessage(tab.id, {
        type: 'SNAPLOOP_PREVIEW_OVERLAY',
        rect: settings.rect,
        durationMs: 1400
      });
      setStatus(`Highlighted rectangle (${settings.rect.x}, ${settings.rect.y}, ${settings.rect.width}×${settings.rect.height}) on page.`, 'info');
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  // Dynamic Button Picker & Live Test Finder
  el.pickElementBtn.addEventListener('click', async () => {
    try {
      const tab = await getTargetWebTab();
      await ensureContentScript(tab.id);
      await chrome.tabs.sendMessage(tab.id, { type: 'SNAPLOOP_START_ELEMENT_PICKER' });
      setStatus('Hover over the button you want to automate (e.g. the > Next button) and click it...', 'info');
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  el.previewElementBtn.addEventListener('click', async () => {
    syncInputsToSettings();
    if (!settings.elementTarget) {
      setStatus('No button selected yet. Click "Pick Button" first.', 'error');
      return;
    }
    try {
      const tab = await getTargetWebTab();
      await ensureContentScript(tab.id);
      const res = await chrome.tabs.sendMessage(tab.id, {
        type: 'SNAPLOOP_PREVIEW_OVERLAY',
        elementTarget: settings.elementTarget,
        durationMs: 1600
      });
      if (!res || !res.ok) {
        setStatus((res && res.error) || 'Target button not found on the current page.', 'error');
      } else {
        setStatus(`Found ${res.label} at live position (${res.x}, ${res.y}).`, 'success');
      }
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  // Fixed X, Y Picker & Preview
  el.pickClickBtn.addEventListener('click', async () => {
    try {
      const tab = await getTargetWebTab();
      await ensureContentScript(tab.id);
      await chrome.tabs.sendMessage(tab.id, { type: 'SNAPLOOP_START_CLICK_PICKER' });
      setStatus('Click any fixed X, Y point on the active webpage...', 'info');
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  el.previewClickBtn.addEventListener('click', async () => {
    try {
      const tab = await getTargetWebTab();
      await ensureContentScript(tab.id);
      await chrome.tabs.sendMessage(tab.id, {
        type: 'SNAPLOOP_PREVIEW_OVERLAY',
        point: settings.clickPoint,
        durationMs: 1400
      });
      setStatus(`Showing fixed target marker at (${settings.clickPoint.x}, ${settings.clickPoint.y}).`, 'info');
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  el.connectScreenBtn.addEventListener('click', async () => {
    try {
      await connectScreenStream();
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  // Loop Controls
  el.loopPresets.forEach((chip) => {
    chip.addEventListener('click', () => {
      settings.loopCount = Number(chip.dataset.loops);
      renderSettingsToUI();
      saveSettings();
    });
  });

  el.loopCount.addEventListener('change', () => {
    settings.loopCount = Math.max(1, Math.min(999, Number(el.loopCount.value) || 1));
    renderSettingsToUI();
    saveSettings();
  });

  el.loopDelay.addEventListener('change', () => {
    settings.loopDelay = Math.max(250, Math.min(60000, Number(el.loopDelay.value) || 1000));
    renderSettingsToUI();
    saveSettings();
  });

  el.sequenceOrder.addEventListener('change', () => {
    settings.sequenceOrder = el.sequenceOrder.value;
    saveSettings();
  });

  el.playLoopBtn.addEventListener('click', runAutomationLoop);

  el.stopLoopBtn.addEventListener('click', () => {
    stopRequested = true;
    setStatus('Stopping loop after current step...', 'info');
  });

  // Export Format Controls
  el.formatBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.outputFormat = btn.dataset.format;
      renderSettingsToUI();
      saveSettings();
    });
  });

  el.filenamePrefix.addEventListener('change', () => {
    settings.filenamePrefix = sanitizeFilenamePrefix(el.filenamePrefix.value);
    renderSettingsToUI();
    saveSettings();
  });

  el.autoSaveToggle.addEventListener('change', () => {
    settings.autoSave = el.autoSaveToggle.checked;
    saveSettings();
  });

  el.exportNowBtn.addEventListener('click', async () => {
    syncInputsToSettings();
    saveSettings();
    try {
      await exportFrames(capturedFrames, settings.outputFormat);
    } catch (err) {
      setStatus(err.message || String(err), 'error');
    }
  });

  el.clearCapturesBtn.addEventListener('click', () => {
    capturedFrames = [];
    updateGalleryUI();
    setStatus('Cleared captured frames gallery.', 'info');
  });

  el.galleryList.addEventListener('click', async (e) => {
    const btn = e.target.closest('.frame-btn');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;

    if (action === 'remove') {
      capturedFrames = capturedFrames.filter((f) => f.id !== id);
      updateGalleryUI();
    } else if (action === 'save-single') {
      const frame = capturedFrames.find((f) => f.id === id);
      if (frame) {
        try {
          await exportFrames([frame], settings.outputFormat);
        } catch (err) {
          setStatus(err.message || String(err), 'error');
        }
      }
    }
  });

  // Listen for Picked Region / Dynamic Button / Coordinates from Content Script
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || typeof message.type !== 'string') return;

    if (message.type === 'SNAPLOOP_RECT_PICKED' && message.rect) {
      settings.captureMode = 'rectangle';
      settings.rect = message.rect;
      renderSettingsToUI();
      setStatus(
        `Rectangle set: X=${message.rect.x}, Y=${message.rect.y}, ${message.rect.width}×${message.rect.height} px.`,
        'success'
      );
    } else if (message.type === 'SNAPLOOP_ELEMENT_PICKED' && message.elementTarget) {
      settings.clickTargetMode = 'element';
      settings.elementTarget = message.elementTarget;
      renderSettingsToUI();
      setStatus(
        `Dynamic button locked: ${message.elementTarget.label} — will track its position automatically.`,
        'success'
      );
    } else if (message.type === 'SNAPLOOP_CLICK_PICKED' && message.point) {
      settings.clickTargetMode = 'coordinates';
      settings.clickPoint = message.point;
      renderSettingsToUI();
      setStatus(
        `Fixed click target set: (${message.point.x}, ${message.point.y}) on ${message.point.label || 'page'}.`,
        'success'
      );
    } else if (message.type === 'SNAPLOOP_PICK_CANCELLED') {
      setStatus('Selection cancelled.', 'info');
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.snaploopSettings && changes.snaploopSettings.newValue) {
      settings = {
        ...settings,
        ...changes.snaploopSettings.newValue
      };
      renderSettingsToUI();
    }
  });

  // Initialize
  loadSettings();
  updateScreenStreamBadge();
  updateGalleryUI();
})();
