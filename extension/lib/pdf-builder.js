// SnapLoop Zero-Dependency Multi-Page PDF 1.4 Builder
// Embeds captured screenshots as full-resolution DCTDecode JPEG streams, one page per screenshot.

window.SnapLoopPdfBuilder = (() => {
  const encoder = new TextEncoder();

  function asciiBytes(str) {
    return encoder.encode(str);
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode captured image for PDF export.'));
      img.src = dataUrl;
    });
  }

  async function dataUrlToJpegBytes(dataUrl, quality = 0.94) {
    const img = await loadImage(dataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    // Fill white backdrop so any transparent pixels render cleanly in PDF JPEG stream
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas JPEG encoding failed.'))),
        'image/jpeg',
        quality
      );
    });

    const buffer = await blob.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      width,
      height
    };
  }

  /**
   * Builds a multi-page PDF Blob from an array of frame objects ({ dataUrl, width, height }).
   * @param {Array<{dataUrl: string}>} frames
   * @returns {Promise<Blob>}
   */
  async function buildPdfFromFrames(frames) {
    if (!Array.isArray(frames) || frames.length === 0) {
      throw new Error('No captured frames available to export as PDF.');
    }

    const preparedPages = [];
    for (const frame of frames) {
      const jpeg = await dataUrlToJpegBytes(frame.dataUrl, 0.94);
      preparedPages.push(jpeg);
    }

    const chunks = [];
    let byteOffset = 0;

    function pushBytes(uint8) {
      chunks.push(uint8);
      byteOffset += uint8.byteLength;
    }

    function pushAscii(str) {
      pushBytes(asciiBytes(str));
    }

    // PDF 1.4 Header + 4 high-bit binary comment bytes per PDF spec
    pushBytes(
      new Uint8Array([
        0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, // %PDF-1.4\n
        0x25, 0xff, 0xff, 0xff, 0xff, 0x0a                     // %\xFF\xFF\xFF\xFF\n
      ])
    );

    const pageCount = preparedPages.length;
    // Object 1: Catalog
    // Object 2: Pages tree
    // Per page i: pageObj (3 + i*3), contentObj (4 + i*3), imageObj (5 + i*3)
    const totalObjects = 3 + pageCount * 3; // includes object 0 in xref
    const offsets = new Array(totalObjects).fill(0);

    // 1 0 obj: Catalog
    offsets[1] = byteOffset;
    pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // 2 0 obj: Pages root
    const kidsRefs = preparedPages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    offsets[2] = byteOffset;
    pushAscii(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pageCount} >>\nendobj\n`);

    // Page, Content Stream, and Image XObject per screenshot
    for (let i = 0; i < pageCount; i++) {
      const { bytes: jpegBytes, width, height } = preparedPages[i];
      const pageObjId = 3 + i * 3;
      const contentObjId = pageObjId + 1;
      const imageObjId = pageObjId + 2;

      // Convert pixel dimensions to PDF points (96 DPI -> 72 pt/in = 0.75)
      const ptW = Number((width * 0.75).toFixed(2));
      const ptH = Number((height * 0.75).toFixed(2));

      // Page object
      offsets[pageObjId] = byteOffset;
      pushAscii(
        `${pageObjId} 0 obj\n` +
          `<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${ptW} ${ptH} ] ` +
          `/Resources << /XObject << /Im0 ${imageObjId} 0 R >> >> ` +
          `/Contents ${contentObjId} 0 R >>\n` +
          `endobj\n`
      );

      // Content stream drawing the image across the full page
      const contentStreamStr = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
      const contentStreamBytes = asciiBytes(contentStreamStr);
      offsets[contentObjId] = byteOffset;
      pushAscii(`${contentObjId} 0 obj\n<< /Length ${contentStreamBytes.byteLength} >>\nstream\n`);
      pushBytes(contentStreamBytes);
      pushAscii('endstream\nendobj\n');

      // JPEG Image XObject
      offsets[imageObjId] = byteOffset;
      pushAscii(
        `${imageObjId} 0 obj\n` +
          `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
          `/Length ${jpegBytes.byteLength} >>\n` +
          `stream\n`
      );
      pushBytes(jpegBytes);
      pushAscii('\nendstream\nendobj\n');
    }

    // Cross-reference table (strictly 20 bytes per entry)
    const xrefOffset = byteOffset;
    pushAscii(`xref\n0 ${totalObjects}\n`);
    pushAscii('0000000000 65535 f \n');
    for (let id = 1; id < totalObjects; id++) {
      const padded = String(offsets[id]).padStart(10, '0');
      pushAscii(`${padded} 00000 n \n`);
    }

    // Trailer
    pushAscii(
      `trailer\n` +
        `<< /Size ${totalObjects} /Root 1 0 R >>\n` +
        `startxref\n` +
        `${xrefOffset}\n` +
        `%%EOF\n`
    );

    return new Blob(chunks, { type: 'application/pdf' });
  }

  return {
    buildPdfFromFrames
  };
})();
