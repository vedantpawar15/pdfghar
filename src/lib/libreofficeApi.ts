// LibreOffice API client — calls your self-hosted conversion server on AWS Lightsail

const API_URL = import.meta.env.VITE_LIBREOFFICE_API_URL;
const API_KEY = import.meta.env.VITE_LIBREOFFICE_API_KEY;

export type ConversionType =
  | 'docx-to-pdf'
  | 'doc-to-pdf'
  | 'xlsx-to-pdf'
  | 'xls-to-pdf'
  | 'pptx-to-pdf'
  | 'ppt-to-pdf'
  | 'html-to-pdf'
  | 'pdf-to-docx'
  | 'pdf-to-xlsx'
  | 'pdf-to-pptx'
  | 'pdf-to-pdfa';

/**
 * Sends a file to the LibreOffice API and returns the converted file as a Blob.
 */
export async function convertWithLibreOffice(
  file: File,
  conversionType: ConversionType
): Promise<{ blob: Blob; fileName: string }> {
  if (!API_URL) {
    throw new Error('VITE_LIBREOFFICE_API_URL is not configured');
  }
  if (!API_KEY) {
    throw new Error('VITE_LIBREOFFICE_API_KEY is not configured');
  }

  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/convert/${conversionType}`, {
    method: 'POST',
    headers: {
      'x-api-key': API_KEY,
    },
    body: formData,
  });

  if (!response.ok) {
    let errorMessage = `Conversion failed (${response.status})`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.error || errorMessage;
    } catch {
      // response wasn't JSON
    }
    throw new Error(errorMessage);
  }

  const blob = await response.blob();

  // Get filename from Content-Disposition header, or fall back to a default
  const disposition = response.headers.get('Content-Disposition');
  let fileName = response.headers.get('X-Original-Name') || '';
  if (!fileName && disposition) {
    const match = disposition.match(/filename="?([^"]+)"?/);
    if (match) fileName = match[1];
  }
  if (!fileName) {
    // Build a fallback name from the original file + conversion target extension
    const baseName = file.name.replace(/\.[^/.]+$/, '');
    const extMap: Record<string, string> = {
      'docx-to-pdf': '.pdf',
      'doc-to-pdf': '.pdf',
      'xlsx-to-pdf': '.pdf',
      'xls-to-pdf': '.pdf',
      'pptx-to-pdf': '.pdf',
      'ppt-to-pdf': '.pdf',
      'html-to-pdf': '.pdf',
      'pdf-to-docx': '.docx',
      'pdf-to-xlsx': '.xlsx',
      'pdf-to-pptx': '.pptx',
      'pdf-to-pdfa': '.pdf',
    };
    fileName = baseName + (extMap[conversionType] || '.pdf');
  }

  return { blob, fileName };
}

