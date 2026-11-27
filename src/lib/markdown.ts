export function countWords(text: string): number {
  const cleaned = text
    .replace(/^#+\s+/gm, "")
    .replace(/[*_`~>#-]/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function inlineMarkdownToHtml(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^\w*])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
  out = out.replace(/(^|[^\w_])_([^_\n]+?)_(?!_)/g, "$1<em>$2</em>");
  out = out.replace(/`([^`\n]+?)`/g, "<code>$1</code>");
  return out;
}

export function markdownToBodyHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push("<hr />");
      continue;
    }
    if (/^###\s+/.test(trimmed)) {
      blocks.push(`<h3>${inlineMarkdownToHtml(trimmed.replace(/^###\s+/, ""))}</h3>`);
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      blocks.push(`<h2>${inlineMarkdownToHtml(trimmed.replace(/^##\s+/, ""))}</h2>`);
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      blocks.push(`<h1>${inlineMarkdownToHtml(trimmed.replace(/^#\s+/, ""))}</h1>`);
      continue;
    }
    if (/^>\s+/.test(trimmed)) {
      blocks.push(`<blockquote><p>${inlineMarkdownToHtml(trimmed.replace(/^>\s+/, ""))}</p></blockquote>`);
      continue;
    }
    blocks.push(`<p>${inlineMarkdownToHtml(trimmed)}</p>`);
  }

  return blocks.join("\n");
}

export function extractOutline(markdown: string): Array<{ level: number; text: string; line: number }> {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const headings: Array<{ level: number; text: string; line: number }> = [];
  lines.forEach((line, idx) => {
    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].trim(),
        line: idx + 1,
      });
    }
  });
  return headings;
}

export function buildStandaloneHtmlDocument(
  novelTitle: string,
  chapters: Array<{ title: string; content: string }>
): string {
  const sections = chapters
    .map(
      (ch) => `    <section class="chapter">
      <h1>${escapeHtml(ch.title)}</h1>
      ${markdownToBodyHtml(ch.content)}
    </section>`
    )
    .join("\n<hr class=\"chapter-break\" />\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(novelTitle)}</title>
  <style>
    body { max-width: 720px; margin: 3rem auto; padding: 0 1.5rem; font-family: Georgia, serif; line-height: 1.75; color: #1c1917; background: #faf8f5; }
    h1 { font-size: 2rem; margin-top: 2.5rem; border-bottom: 1px solid #d6d3d1; padding-bottom: 0.4rem; }
    h2 { font-size: 1.35rem; margin-top: 1.8rem; color: #44403c; }
    p { margin: 1rem 0; text-indent: 1.25em; }
    hr { border: 0; border-top: 1px solid #d6d3d1; margin: 2rem auto; width: 40%; }
    hr.chapter-break { width: 100%; margin: 3.5rem 0; }
    blockquote { border-left: 3px solid #a8a29e; padding-left: 1rem; color: #57534e; font-style: italic; }
  </style>
</head>
<body>
  <header>
    <h1 style="text-align:center;border:0;font-size:2.5rem;">${escapeHtml(novelTitle)}</h1>
  </header>
${sections}
</body>
</html>`;
}
