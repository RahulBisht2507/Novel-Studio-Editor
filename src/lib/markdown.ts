export function isHtmlContent(text: string): boolean {
  return /<\/?(p|h[1-6]|ul|ol|li|blockquote|hr|div|strong|em|u|s|span)\b[^>]*>/i.test(text);
}

export function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|div)>/gi, "\n")
    .replace(/<\/?(strong|b|em|i|u|s|span|code|a)\b[^>]*>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function countWords(text: string): number {
  const plain = isHtmlContent(text)
    ? stripHtmlToPlainText(text)
    : text.replace(/^#+\s+/gm, "").replace(/[*_`~>#-]/g, " ");
  const cleaned = plain.trim();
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

export function renderMarkdownToSafeHtml(content: string): string {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let listItems: string[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  function flushList() {
    if (!listType || listItems.length === 0) return;
    blocks.push(`<${listType}>${listItems.join("")}</${listType}>`);
    listType = null;
    listItems = [];
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      flushList();
      if (inCodeBlock) {
        blocks.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCodeBlock = false;
        codeLines = [];
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    if (!trimmed) {
      flushList();
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushList();
      blocks.push("<hr />");
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== "ul") {
        flushList();
        listType = "ul";
      }
      listItems.push(`<li>${inlineMarkdownToHtml(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== "ol") {
        flushList();
        listType = "ol";
      }
      listItems.push(`<li>${inlineMarkdownToHtml(olMatch[1])}</li>`);
      continue;
    }

    flushList();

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

  flushList();
  if (inCodeBlock && codeLines.length > 0) {
    blocks.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }

  return blocks.join("\n");
}

export function markdownToBodyHtml(content: string): string {
  if (isHtmlContent(content)) {
    return content;
  }

  return renderMarkdownToSafeHtml(content);
}

export function htmlToMarkdown(content: string): string {
  if (!isHtmlContent(content)) return content;

  return content
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n\n")
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, "\n> $1\n\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<\/(ul|ol)>/gi, "\n")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<s[^>]*>([\s\S]*?)<\/s>/gi, "~~$1~~")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "$1\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractOutline(content: string): Array<{ level: number; text: string; line: number }> {
  if (isHtmlContent(content)) {
    const headings: Array<{ level: number; text: string; line: number }> = [];
    const regex = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
    let match: RegExpExecArray | null;
    let index = 1;
    while ((match = regex.exec(content)) !== null) {
      const text = stripHtmlToPlainText(match[2]).trim();
      if (text) {
        headings.push({
          level: Number(match[1]),
          text,
          line: index++,
        });
      }
    }
    return headings;
  }

  const lines = content.replace(/\r\n/g, "\n").split("\n");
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
    p { margin: 1rem 0; }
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
