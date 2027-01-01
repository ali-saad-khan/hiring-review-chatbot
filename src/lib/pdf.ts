import { extractText, getDocumentProxy } from 'unpdf';

export type PdfResult = { ok: true; text: string; pages: number } | { ok: false; reason: string };

export const MIN_CHARS = 200;

export async function readPdf(bytes: Uint8Array): Promise<PdfResult> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const joined = text.join('\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (joined.length < MIN_CHARS) {
      return { ok: false, reason: `Almost no text could be extracted (${joined.length} characters). It is probably a scanned image.` };
    }
    return { ok: true, text: joined, pages: totalPages };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: /password/i.test(message) ? 'Password protected PDF' : `Not a readable PDF (${message.slice(0, 120)})` };
  }
}
