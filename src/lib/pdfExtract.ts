/**
 * Ephemeral, 100% client-side PDF & study document text extractor.
 * - Dynamically imports pdfjs-dist ONLY when a user uploads a PDF (0 bytes added to initial JS bundle).
 * - Uses Vite-bundled local worker (?url) served from 'self' to respect strict CSP.
 * - Raw PDF bytes NEVER leave the browser and are discarded right after text extraction.
 */

export interface ExtractedDocument {
  fileName: string;
  pageCount: number;
  pagesRead: number;
  text: string;
  wordCount: number;
  looksScanned: boolean;
}

const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB client-side safety guard
const MAX_PAGES_TO_READ = 25;
const MAX_OUTPUT_CHARS = 60_000;

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/ﬁ/g, 'fi')
    .replace(/ﬂ/g, 'fl')
    .replace(/([a-zA-Z])-\s*\n\s*([a-zA-Z])/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractTextFromStudyFile(
  file: File,
  opts?: {
    fromPage?: number;
    toPage?: number;
    onProgress?: (label: string) => void;
  },
): Promise<ExtractedDocument> {
  if (!file) {
    throw new Error('Please choose a PDF, TXT, or Markdown file.');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('File is larger than 20 MB. Please split or choose a smaller chapter PDF.');
  }

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || file.type === 'text/plain' || file.type === 'text/markdown') {
    opts?.onProgress?.('Reading text file locally…');
    const raw = await file.text();
    const cleaned = cleanExtractedText(raw).slice(0, MAX_OUTPUT_CHARS);
    const words = cleaned ? cleaned.split(/\s+/).length : 0;
    return {
      fileName: file.name,
      pageCount: 1,
      pagesRead: 1,
      text: cleaned,
      wordCount: words,
      looksScanned: words < 10,
    };
  }

  const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
  if (!isPdf) {
    throw new Error('Please pick a .pdf, .txt, or .md file.');
  }

  opts?.onProgress?.('Loading offline PDF reader…');

  // Dynamic imports keep initial app bundle tiny & avoid loading PDF worker until needed.
  const [pdfjs, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  if (pdfjs.GlobalWorkerOptions && workerMod?.default) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  let data: Uint8Array | null = new Uint8Array(await file.arrayBuffer());
  let activeTask: ReturnType<typeof pdfjs.getDocument> | null = null;
  let pdfDoc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']> | null = null;

  try {
    activeTask = pdfjs.getDocument({
      data,
      useSystemFonts: true,
    });
    pdfDoc = await activeTask.promise;
    const totalPages = pdfDoc.numPages;

    const start = Math.max(1, Math.min(totalPages, Math.floor(opts?.fromPage ?? 1)));
    const rawEnd = opts?.toPage ? Math.min(totalPages, Math.floor(opts.toPage)) : Math.min(totalPages, start + MAX_PAGES_TO_READ - 1);
    const end = Math.max(start, Math.min(rawEnd, start + MAX_PAGES_TO_READ - 1));

    const chunks: string[] = [];
    let totalChars = 0;

    for (let p = start; p <= end; p++) {
      opts?.onProgress?.(`Reading page ${p} of ${end} locally…`);
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const str = item.str;
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5] ?? 0) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = str;
        } else {
          currentLine += (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
        }
        if (item.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
          lastY = null;
        } else {
          lastY = y;
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      page.cleanup();

      const pageText = lines.join('\n').trim();
      if (pageText) {
        chunks.push(pageText);
        totalChars += pageText.length;
        if (totalChars >= MAX_OUTPUT_CHARS) break;
      }
    }

    const combined = cleanExtractedText(chunks.join('\n\n')).slice(0, MAX_OUTPUT_CHARS);
    const wordCount = combined ? combined.split(/\s+/).length : 0;
    const looksScanned = totalPages > 0 && wordCount < 25;

    return {
      fileName: file.name,
      pageCount: totalPages,
      pagesRead: end - start + 1,
      text: combined,
      wordCount,
      looksScanned,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/password/i.test(msg)) {
      throw new Error('This PDF is password-protected. Please unlock it or paste the chapter text.');
    }
    throw new Error('Could not read this PDF locally. Try another PDF or paste the text directly.');
  } finally {
    // Discard raw bytes and worker memory immediately
    data = null;
    try {
      await pdfDoc?.cleanup();
    } catch {
      // ignore
    }
    try {
      await activeTask?.destroy();
    } catch {
      // ignore
    }
  }
}
