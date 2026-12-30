const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { Resvg } = require('@resvg/resvg-js');
const QRCode = require('qrcode');

const QR_GRADIENT_START = '#096066';
const QR_GRADIENT_END = '#093946';
const QR_BACKGROUND = '#FFFFFF';
const QR_ERROR_CORRECTION_LEVEL = 'H';
const QR_QUIET_ZONE_MODULES = 4;
const DEFAULT_QR_PNG_WIDTH = 640;
const MAX_QR_CACHE_ENTRIES = 200;

const qrSvgCache = new Map();
const qrPngCache = new Map();

function getLru(cache, key) {
  if (!cache.has(key)) return undefined;
  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);
  return value;
}

function setLru(cache, key, value) {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_QR_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

function clearQrCache() {
  qrSvgCache.clear();
  qrPngCache.clear();
}

const ALMANA_SYMBOL_PATH = path.join(
  __dirname,
  '..',
  'assets',
  'almana-symbol.svg',
);

let cachedSymbolInnerMarkup = null;

/**
 * Loads the approved Almana floral symbol vector markup directly from the
 * project's brand asset without redrawing or approximating its geometry.
 */
function loadAlmanaSymbolInnerMarkup() {
  if (cachedSymbolInnerMarkup) {
    return cachedSymbolInnerMarkup;
  }

  const rawSvg = fs.readFileSync(ALMANA_SYMBOL_PATH, 'utf8');
  const match = /<svg[^>]*>([\s\S]*?)<\/svg>/i.exec(rawSvg);
  if (!match?.[1]) {
    throw new Error('Approved Almana symbol SVG asset is invalid or unreadable');
  }

  cachedSymbolInnerMarkup = match[1].trim();
  return cachedSymbolInnerMarkup;
}

/**
 * Generates an opaque, cryptographically random URL-safe QR token.
 * Never embeds MongoDB ObjectIds, medicine names, or private metadata.
 */
function generateQrToken() {
  return randomBytes(16).toString('base64url');
}

function buildPublicMedicineUrl(publicAppUrl, qrToken) {
  const base = String(publicAppUrl).replace(/\/+$/, '');
  return `${base}/medicine/${qrToken}`;
}

function isInsideFinderPattern(row, col, size) {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function computeCenterLogoClearance(moduleCount) {
  // Target ~20% of matrix width (<= 4.5% of total area, well within ECC H 30% capacity)
  let clearModules = Math.floor(moduleCount * 0.21);
  if (clearModules < 7) clearModules = 7;
  if (clearModules > Math.floor(moduleCount * 0.23)) {
    clearModules = Math.floor(moduleCount * 0.23);
  }
  // Match parity with moduleCount so the cleared square is centered to the exact module
  if (clearModules % 2 !== moduleCount % 2) {
    clearModules -= 1;
  }
  if (clearModules < 5) clearModules = 5;

  const start = (moduleCount - clearModules) / 2;
  const end = start + clearModules - 1;
  return { clearModules, start, end };
}

function renderFinderPatternSvg(originX, originY, unit, gradientId) {
  const outerSize = 7 * unit;
  const midOffset = unit;
  const midSize = 5 * unit;
  const innerOffset = 2 * unit;
  const innerSize = 3 * unit;

  return [
    `<rect x="${originX}" y="${originY}" width="${outerSize}" height="${outerSize}" rx="${(unit * 1.15).toFixed(2)}" fill="url(#${gradientId})" />`,
    `<rect x="${originX + midOffset}" y="${originY + midOffset}" width="${midSize}" height="${midSize}" rx="${(unit * 0.65).toFixed(2)}" fill="${QR_BACKGROUND}" />`,
    `<rect x="${originX + innerOffset}" y="${originY + innerOffset}" width="${innerSize}" height="${innerSize}" rx="${(unit * 0.5).toFixed(2)}" fill="url(#${gradientId})" />`,
  ].join('');
}

/**
 * Generates a scannable, Almana-branded linear-gradient QR SVG with
 * Error Correction Level H, full 4-module quiet zone, intact finder patterns,
 * and the official Almana floral symbol on a clean white center backing plate.
 */
async function generateQrSvg(url) {
  const cacheKey = String(url);
  const cached = getLru(qrSvgCache, cacheKey);
  if (cached) {
    return cached;
  }

  const qr = QRCode.create(url, {
    errorCorrectionLevel: QR_ERROR_CORRECTION_LEVEL,
  });

  const moduleCount = qr.modules.size;
  const unit = 12;
  const quiet = QR_QUIET_ZONE_MODULES * unit;
  const matrixPx = moduleCount * unit;
  const totalPx = matrixPx + quiet * 2;
  const gradientId = 'almana-qr-gradient';

  const clearance = computeCenterLogoClearance(moduleCount);

  // Build crisp data modules (omitting finder patterns and the centered logo zone)
  const moduleRects = [];
  const moduleSize = +(unit * 0.94).toFixed(2);
  const moduleInset = +((unit - moduleSize) / 2).toFixed(2);
  const moduleRadius = +(unit * 0.22).toFixed(2);

  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (!qr.modules.get(row, col)) continue;
      if (isInsideFinderPattern(row, col, moduleCount)) continue;
      if (
        row >= clearance.start &&
        row <= clearance.end &&
        col >= clearance.start &&
        col <= clearance.end
      ) {
        continue;
      }

      const x = +(quiet + col * unit + moduleInset).toFixed(2);
      const y = +(quiet + row * unit + moduleInset).toFixed(2);
      moduleRects.push(
        `<rect x="${x}" y="${y}" width="${moduleSize}" height="${moduleSize}" rx="${moduleRadius}" />`,
      );
    }
  }

  const finderPatterns = [
    renderFinderPatternSvg(quiet, quiet, unit, gradientId),
    renderFinderPatternSvg(quiet + (moduleCount - 7) * unit, quiet, unit, gradientId),
    renderFinderPatternSvg(quiet, quiet + (moduleCount - 7) * unit, unit, gradientId),
  ].join('');

  // Centered white backing plate strictly inside the cleared module window
  const plateSize = clearance.clearModules * unit;
  const plateX = quiet + clearance.start * unit;
  const plateY = quiet + clearance.start * unit;
  const plateRx = +(plateSize * 0.24).toFixed(2);
  const plateStroke = +(Math.max(1.2, unit * 0.14)).toFixed(2);

  // Fit official 480x480 Almana symbol cleanly inside the backing plate with breathing margin
  const symbolPadding = plateSize * 0.14;
  const symbolDrawSize = plateSize - symbolPadding * 2;
  const symbolScale = symbolDrawSize / 480;
  const symbolX = +(plateX + symbolPadding).toFixed(2);
  const symbolY = +(plateY + symbolPadding).toFixed(2);
  const almanaSymbolMarkup = loadAlmanaSymbolInnerMarkup();

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalPx} ${totalPx}" width="${totalPx}" height="${totalPx}" shape-rendering="geometricPrecision" role="img" aria-label="Almana Medicine QR Code">`,
    '<defs>',
    `<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${quiet}" y1="${quiet}" x2="${quiet + matrixPx}" y2="${quiet + matrixPx}">`,
    `<stop offset="0%" stop-color="${QR_GRADIENT_START}" />`,
    `<stop offset="100%" stop-color="${QR_GRADIENT_END}" />`,
    '</linearGradient>',
    '</defs>',
    `<rect width="${totalPx}" height="${totalPx}" fill="${QR_BACKGROUND}" />`,
    `<g fill="url(#${gradientId})">`,
    moduleRects.join(''),
    '</g>',
    finderPatterns,
    `<rect x="${plateX}" y="${plateY}" width="${plateSize}" height="${plateSize}" rx="${plateRx}" fill="${QR_BACKGROUND}" stroke="#D8ECEE" stroke-width="${plateStroke}" />`,
    `<g transform="translate(${symbolX} ${symbolY}) scale(${symbolScale.toFixed(6)})">`,
    almanaSymbolMarkup,
    '</g>',
    '</svg>',
  ].join('');

  setLru(qrSvgCache, cacheKey, svg);
  return svg;
}

async function generateQrPngBuffer(url, options = {}) {
  const width = options.width ?? DEFAULT_QR_PNG_WIDTH;
  const cacheKey = `${url}:${width}`;
  const cached = getLru(qrPngCache, cacheKey);
  if (cached) {
    return cached;
  }

  const svg = await generateQrSvg(url);
  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: width,
    },
    background: QR_BACKGROUND,
    font: {
      loadSystemFonts: false,
    },
  });
  const pngBuffer = Buffer.from(resvg.render().asPng());
  setLru(qrPngCache, cacheKey, pngBuffer);
  return pngBuffer;
}

async function generateQrImageDataUrl(url, options = {}) {
  const pngBuffer = await generateQrPngBuffer(url, options);
  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

module.exports = {
  QR_GRADIENT_START,
  QR_GRADIENT_END,
  QR_ERROR_CORRECTION_LEVEL,
  MAX_QR_CACHE_ENTRIES,
  clearQrCache,
  generateQrToken,
  buildPublicMedicineUrl,
  generateQrPngBuffer,
  generateQrImageDataUrl,
  generateQrSvg,
};
