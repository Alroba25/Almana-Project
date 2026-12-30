const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const {
  QR_ERROR_CORRECTION_LEVEL,
  QR_GRADIENT_END,
  QR_GRADIENT_START,
  buildPublicMedicineUrl,
  generateQrImageDataUrl,
  generateQrPngBuffer,
  generateQrSvg,
  generateQrToken,
} = require('../src/utils/qr');

function decodeQrFromPngBuffer(pngBuffer) {
  const parsed = PNG.sync.read(pngBuffer);
  const decoded = jsQR(
    new Uint8ClampedArray(parsed.data),
    parsed.width,
    parsed.height,
  );
  return decoded ? decoded.data : null;
}

describe('Branded Gradient QR Code with Almana Center Symbol', () => {
  it('generates SVG with exact Almana gradient colors, ECC level H, white background, and Almana symbol', async () => {
    const token = generateQrToken();
    const url = buildPublicMedicineUrl('http://localhost:3000', token);
    const svg = await generateQrSvg(url);

    expect(QR_ERROR_CORRECTION_LEVEL).toBe('H');
    expect(svg).toContain('<linearGradient');
    expect(svg).toContain(`stop-color="${QR_GRADIENT_START}"`);
    expect(svg).toContain(`stop-color="${QR_GRADIENT_END}"`);
    expect(svg).toContain('fill="#FFFFFF"');
    // Official Almana floral symbol stroke color and paths embedded from asset
    expect(svg).toContain('stroke="#08B3AB"');
    expect(svg).toContain('M -55 -15');
  });

  it('decodes branded gradient + center-logo PNG cleanly to the exact medicine URL across full and printable label sizes', async () => {
    const urls = [
      buildPublicMedicineUrl('http://localhost:3000', generateQrToken()),
      buildPublicMedicineUrl(
        'https://pharmacy.almana-hospital.example.org',
        generateQrToken(),
      ),
    ];

    // Test high-res digital download, standard display, and compact printed label sizes
    const widths = [640, 320, 240, 180];

    for (const expectedUrl of urls) {
      for (const width of widths) {
        const pngBuffer = await generateQrPngBuffer(expectedUrl, { width });
        const decoded = decodeQrFromPngBuffer(pngBuffer);
        expect(decoded).toBe(expectedUrl);
      }

      // Also decode the exact base64 Data URL returned by the API endpoint
      const dataUrl = await generateQrImageDataUrl(expectedUrl);
      expect(dataUrl).toMatch(/^data:image\/png;base64,/);
      const base64Payload = dataUrl.replace(/^data:image\/png;base64,/, '');
      const decodedFromDataUrl = decodeQrFromPngBuffer(
        Buffer.from(base64Payload, 'base64'),
      );
      expect(decodedFromDataUrl).toBe(expectedUrl);
    }
  });

  it('preserves pure white quiet zone around all four edges of the rendered QR PNG', async () => {
    const url = buildPublicMedicineUrl('http://localhost:3000', generateQrToken());
    const pngBuffer = await generateQrPngBuffer(url, { width: 400 });
    const parsed = PNG.sync.read(pngBuffer);

    const checkWhite = (x, y) => {
      const idx = (y * parsed.width + x) * 4;
      expect(parsed.data[idx]).toBe(255);
      expect(parsed.data[idx + 1]).toBe(255);
      expect(parsed.data[idx + 2]).toBe(255);
    };

    checkWhite(2, 2);
    checkWhite(parsed.width - 3, 2);
    checkWhite(2, parsed.height - 3);
    checkWhite(parsed.width - 3, parsed.height - 3);
  });
});
