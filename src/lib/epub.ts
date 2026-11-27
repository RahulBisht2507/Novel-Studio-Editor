import JSZip from "jszip";
import { escapeHtml, markdownToBodyHtml } from "./markdown";

export interface EpubChapterInput {
  id: string;
  title: string;
  content: string;
}

export async function generateEpubBuffer(
  novelTitle: string,
  authorName: string,
  chapters: EpubChapterInput[]
): Promise<Buffer> {
  const zip = new JSZip();

  // EPUB spec requires mimetype to be uncompressed and first
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });

  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const safeChapters =
    chapters.length > 0
      ? chapters
      : [{ id: "empty", title: "Chapter 1", content: "No chapters yet." }];

  const manifestItems = safeChapters
    .map(
      (_, i) =>
        `    <item id="chap${i + 1}" href="chapter-${i + 1}.xhtml" media-type="application/xhtml+xml"/>`
    )
    .join("\n");

  const spineItems = safeChapters
    .map((_, i) => `    <itemref idref="chap${i + 1}"/>`)
    .join("\n");

  const navLinks = safeChapters
    .map(
      (ch, i) =>
        `        <li><a href="chapter-${i + 1}.xhtml">${escapeHtml(ch.title)}</a></li>`
    )
    .join("\n");

  zip.file(
    "OEBPS/nav.xhtml",
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>${escapeHtml(novelTitle)}</title></head>
<body>
  <nav epub:type="toc">
    <h1>Table of Contents</h1>
    <ol>
${navLinks}
    </ol>
  </nav>
</body>
</html>`
  );

  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${escapeHtml(novelTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "novel")}</dc:identifier>
    <dc:title>${escapeHtml(novelTitle)}</dc:title>
    <dc:creator>${escapeHtml(authorName || "Author")}</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${manifestItems}
  </manifest>
  <spine>
${spineItems}
  </spine>
</package>`
  );

  safeChapters.forEach((ch, i) => {
    const bodyHtml = markdownToBodyHtml(ch.content);
    zip.file(
      `OEBPS/chapter-${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>${escapeHtml(ch.title)}</title>
  <style>
    body { font-family: Georgia, serif; line-height: 1.6; margin: 1.5em; }
    h1 { font-size: 1.6em; margin-bottom: 1em; }
    p { margin: 0.75em 0; text-indent: 1.2em; }
  </style>
</head>
<body>
  <h1>${escapeHtml(ch.title)}</h1>
  ${bodyHtml}
</body>
</html>`
    );
  });

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
