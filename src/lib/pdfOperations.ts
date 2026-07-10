import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';

export type PdfOperation = 'merge' | 'split' | 'rotate' | 'compress' | 'watermark' | 'unlock';

export interface WatermarkConfig {
  text: string;
  fontFamily: 'helvetica' | 'times' | 'courier';
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: { r: number; g: number; b: number };
  opacity: number;
  position: 'top-left' | 'top-center' | 'top-right' | 'middle-left' | 'center' | 'middle-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  mosaic: boolean;
  rotation: number;
}

export interface PdfOperationOptions {
  rotationDegrees?: number;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkConfig?: WatermarkConfig;
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

function downloadPdfBytes(pdfBytes: Uint8Array, filename: string) {
  const blob = new Blob([pdfBytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function mergePDFs(files: File[]): Promise<void> {
  if (files.length < 2) throw new Error('Please select at least 2 PDF files to merge');
  const merged = await PDFDocument.create();
  for (const file of files) {
    const bytes = await readFileAsArrayBuffer(file);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    pages.forEach(page => merged.addPage(page));
  }
  const pdfBytes = await merged.save();
  downloadPdfBytes(pdfBytes, 'merged.pdf');
}

export async function splitPDF(file: File): Promise<void> {
  const bytes = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = doc.getPageCount();
  if (pageCount < 2) throw new Error('PDF has only one page, nothing to split');

  for (let i = 0; i < pageCount; i++) {
    const newDoc = await PDFDocument.create();
    const [page] = await newDoc.copyPages(doc, [i]);
    newDoc.addPage(page);
    const pdfBytes = await newDoc.save();
    downloadPdfBytes(pdfBytes, `page_${i + 1}.pdf`);
  }
}

export async function rotatePDF(file: File, rotationDegrees = 90): Promise<void> {
  const bytes = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  pages.forEach(page => {
    page.setRotation(degrees(page.getRotation().angle + rotationDegrees));
  });
  const pdfBytes = await doc.save();
  const name = file.name.replace(/\.pdf$/i, '') + '_rotated.pdf';
  downloadPdfBytes(pdfBytes, name);
}

export async function compressPDF(file: File): Promise<void> {
  const bytes = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

  // Re-save with object stream compression enabled (pdf-lib default)
  // For images: iterate embedded images and reduce quality where possible
  const pdfBytes = await doc.save({ useObjectStreams: true });

  const originalSize = file.size;
  const newSize = pdfBytes.length;
  const savings = Math.max(0, Math.round((1 - newSize / originalSize) * 100));

  const name = file.name.replace(/\.pdf$/i, '') + '_compressed.pdf';
  downloadPdfBytes(pdfBytes, name);
}

function getFontKey(family: string, bold: boolean, italic: boolean): keyof typeof StandardFonts {
  const map: Record<string, keyof typeof StandardFonts> = {
    'helvetica-false-false': 'Helvetica',
    'helvetica-true-false': 'HelveticaBold',
    'helvetica-false-true': 'HelveticaOblique',
    'helvetica-true-true': 'HelveticaBoldOblique',
    'times-false-false': 'TimesRoman',
    'times-true-false': 'TimesRomanBold',
    'times-false-true': 'TimesRomanItalic',
    'times-true-true': 'TimesRomanBoldItalic',
    'courier-false-false': 'Courier',
    'courier-true-false': 'CourierBold',
    'courier-false-true': 'CourierOblique',
    'courier-true-true': 'CourierBoldOblique',
  };
  return map[`${family}-${bold}-${italic}`] || 'Helvetica';
}

function getPositionCoords(
  position: WatermarkConfig['position'],
  pageW: number, pageH: number, textW: number, textH: number, margin: number
): { x: number; y: number } {
  const positions: Record<string, { x: number; y: number }> = {
    'top-left':      { x: margin, y: pageH - textH - margin },
    'top-center':    { x: (pageW - textW) / 2, y: pageH - textH - margin },
    'top-right':     { x: pageW - textW - margin, y: pageH - textH - margin },
    'middle-left':   { x: margin, y: (pageH - textH) / 2 },
    'center':        { x: (pageW - textW) / 2, y: (pageH - textH) / 2 },
    'middle-right':  { x: pageW - textW - margin, y: (pageH - textH) / 2 },
    'bottom-left':   { x: margin, y: margin },
    'bottom-center': { x: (pageW - textW) / 2, y: margin },
    'bottom-right':  { x: pageW - textW - margin, y: margin },
  };
  return positions[position] || positions['center'];
}

export async function watermarkPDF(file: File, textOrConfig?: string | WatermarkConfig, opacity = 0.15): Promise<void> {
  const bytes = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

  const config: WatermarkConfig = typeof textOrConfig === 'object' ? textOrConfig : {
    text: typeof textOrConfig === 'string' ? textOrConfig : 'PDF Ghar',
    fontFamily: 'helvetica', fontSize: 40, bold: true, italic: false,
    color: { r: 0.5, g: 0.5, b: 0.5 }, opacity,
    position: 'center', mosaic: false, rotation: 45,
  };

  const fontKey = getFontKey(config.fontFamily, config.bold, config.italic);
  const font = await doc.embedFont(StandardFonts[fontKey]);
  const { r, g, b } = config.color;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(config.text, config.fontSize);
    const textH = config.fontSize;

    if (config.mosaic) {
      const spacingX = textW + 80;
      const spacingY = textH + 100;
      for (let y = -spacingY; y < height + spacingY; y += spacingY) {
        for (let x = -spacingX; x < width + spacingX; x += spacingX) {
          page.drawText(config.text, {
            x, y, size: config.fontSize, font,
            color: rgb(r, g, b), opacity: config.opacity,
            rotate: degrees(config.rotation),
          });
        }
      }
    } else {
      const margin = 40;
      const pos = getPositionCoords(config.position, width, height, textW, textH, margin);
      page.drawText(config.text, {
        x: pos.x, y: pos.y, size: config.fontSize, font,
        color: rgb(r, g, b), opacity: config.opacity,
        rotate: degrees(config.rotation),
      });
    }
  }

  const pdfBytes = await doc.save();
  const name = file.name.replace(/\.pdf$/i, '') + '_watermarked.pdf';
  downloadPdfBytes(pdfBytes, name);
}

export async function unlockPDF(file: File): Promise<void> {
  const bytes = await readFileAsArrayBuffer(file);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const newDoc = await PDFDocument.create();
  const pages = await newDoc.copyPages(doc, doc.getPageIndices());
  pages.forEach(page => newDoc.addPage(page));
  const pdfBytes = await newDoc.save();
  const name = file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf';
  downloadPdfBytes(pdfBytes, name);
}

export async function executePdfOperation(
  operation: PdfOperation,
  files: File[],
  options?: PdfOperationOptions
): Promise<void> {
  switch (operation) {
    case 'merge':
      return mergePDFs(files);
    case 'split':
      return splitPDF(files[0]);
    case 'rotate':
      return rotatePDF(files[0], options?.rotationDegrees ?? 90);
    case 'compress':
      return compressPDF(files[0]);
    case 'watermark':
      return watermarkPDF(files[0], options?.watermarkConfig ?? options?.watermarkText ?? 'PDF Ghar', options?.watermarkOpacity ?? 0.15);
    case 'unlock':
      return unlockPDF(files[0]);
    default:
      throw new Error(`Unknown PDF operation: ${operation}`);
  }
}
