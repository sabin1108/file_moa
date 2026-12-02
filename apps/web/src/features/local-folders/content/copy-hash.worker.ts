import { organizationExcerpt, organizationOutline } from "../../../shared/organization-candidates";
import { findTextEvidence, type FindQuery } from "../search/documents/document-find";
import { extractPdfText } from "./pdf/pdf-text";
import { createOcrReader } from "./ocr/ocr-text";
import type { FindSource } from "../search/documents/document-field-match";
import { reusableCachedText, textCacheFormat, type CachedText } from "./text-cache";

type IndexContext = Readonly<{
  owner: string;
  workspace: string;
  connection: string;
  path: readonly string[]
}>;

/** Both operations use the same bytes; text never needs a second read on the UI thread. */

self.onmessage = async (
  event: MessageEvent<
    File | {
      file: File;
      instruction: string;
      find?: FindQuery;
      source?: FindSource;
      index?: IndexContext;
      cached?: CachedText;
      ocr?: boolean
    }
  >,
) => {
  try {
    const request = event.data;
    const file = request instanceof File ? request : request.file;
    const bytes = await file.arrayBuffer();
    const size = bytes.byteLength;
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");

    if (request instanceof File) {
      self.postMessage({ sha256, size: bytes.byteLength });

      return;
    }

    let text: string;
    let pdf: {
      pages: number;
      complete: boolean
    } | undefined;
    let ocr: {
      pages: number;
      complete: boolean
    } | undefined;

    const ocrEnabled = request.ocr === true;
    const cacheHit = reusableCachedText(request.cached, file, sha256, ocrEnabled);

    if (cacheHit && request.cached?.metadata) {
      text = request.cached.text;
      pdf = request.cached.metadata.pdf;
      ocr = request.cached.metadata.ocr;
    } else if (/\.pdf$/iu.test(file.name)) {
      const reader = request.ocr ? createOcrReader() : null;

      try {
        const extracted = await extractPdfText(bytes, reader?.recognize);

        text = extracted.text;
        pdf = { pages: extracted.pages, complete: extracted.complete };

        if (extracted.ocrPages) ocr = { pages: extracted.ocrPages, complete: extracted.complete };

        if (!text.trim()) {
          self.postMessage({ sha256, size, issue: "pdf-no-text", pdf });

          return;
        }
      } catch (error) {
        const name = error instanceof Error ? error.name : "";

        self.postMessage({ sha256, size, issue: name === "PasswordException" ? "pdf-encrypted" : "pdf-invalid" });

        return;
      } finally {
        await reader?.dispose().catch(() => { });
      }
    } else if (/\.(png|jpe?g)$/iu.test(file.name)) {
      if (!request.ocr) {
        self.postMessage({ sha256, size, issue: "ocr-disabled" });

        return;
      }

      const reader = createOcrReader();

      try {
        text = (await reader.readImage(bytes)).slice(0, 200_000);

        if (!text.trim()) {
          self.postMessage({ sha256, size, issue: "ocr-no-text" });

          return;
        }

        ocr = { pages: 1, complete: text.length < 200_000 };
      } catch (error) {
        const code = error instanceof Error ? error.message : "";

        self.postMessage({
          sha256,
          size,
          issue: ["ocr-image-too-large", "ocr-image-invalid"].includes(code) ? code : "ocr-unavailable"
        });

        return;
      } finally {
        await reader.dispose().catch(() => { });
      }
    } else {
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        self.postMessage({ sha256, size: bytes.byteLength, issue: "invalid-utf8" });

        return;
      }
    }

    const excerpt = organizationExcerpt(text, request.instruction);
    const excerptDigest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(excerpt),
    );
    const excerptHash = Array.from(new Uint8Array(excerptDigest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");

    self.postMessage({
      sha256,
      size,
      excerpt,
      ...(/\.md$/iu.test(file.name) ? { outline: organizationOutline(text) } : {}),
      excerptHash,
      fullText: text,
      cacheHit,
      cacheMetadata: {
        format: textCacheFormat(file.name), size, lastModified: file.lastModified, ocrEnabled,
        ...(pdf ? { pdf } : {}), ...(ocr ? { ocr } : {}),
      },
      ...(pdf ? { pdf } : {}),
      ...(ocr ? { ocr } : {}),
      ...(request.find
        ? { finding: findTextEvidence(text, request.find, file.lastModified, request.source) }
        : {}),
    });
  } catch {
    self.postMessage({ error: "hash-read-failed" });
  }
};

export { };
