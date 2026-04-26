import puppeteer from 'puppeteer';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';

// Minimal CommonMark-style markdown → HTML (covers resume use cases)
function markdownToHtml(md: string): string {
  return md
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    // Headings
    .replace(/^#### (.+)$/gm, '<h4>$1</h4>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // Bold/italic
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Horizontal rule
    .replace(/^---+$/gm, '<hr>')
    // Unordered lists
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    // Inline code
    .replace(/`(.+?)`/g, '<code>$1</code>')
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // Paragraphs (double newlines)
    .split(/\n{2,}/)
    .map((block) => {
      block = block.trim();
      if (!block) return '';
      if (/^<(h[1-6]|hr|li)/.test(block)) {
        // Wrap consecutive <li> in <ul>
        if (block.includes('<li>')) {
          return `<ul>${block}</ul>`;
        }
        return block;
      }
      // Inline line breaks within a paragraph
      return `<p>${block.replace(/\n/g, '<br>')}</p>`;
    })
    .join('\n');
}

const CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Calibri', 'Arial', sans-serif;
    font-size: 11pt;
    line-height: 1.45;
    color: #1a1a1a;
    padding: 28px 36px;
    max-width: 780px;
    margin: 0 auto;
  }
  h1 {
    font-size: 22pt;
    font-weight: 700;
    color: #111;
    margin-bottom: 4px;
  }
  h2 {
    font-size: 11pt;
    font-weight: 700;
    color: #1a1a1a;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-top: 18px;
    margin-bottom: 6px;
    padding-bottom: 3px;
    border-bottom: 1.5px solid #333;
  }
  h3 {
    font-size: 11pt;
    font-weight: 700;
    color: #222;
    margin-top: 10px;
    margin-bottom: 2px;
  }
  h4 {
    font-size: 10.5pt;
    font-style: italic;
    font-weight: 400;
    color: #555;
    margin-bottom: 6px;
  }
  p { margin-bottom: 5px; }
  ul {
    margin-left: 18px;
    margin-bottom: 5px;
  }
  li {
    margin-bottom: 3px;
    color: #1a1a1a;
  }
  hr {
    border: none;
    border-top: 1px solid #ccc;
    margin: 10px 0;
  }
  a { color: #1a1a1a; text-decoration: none; }
  code {
    font-family: 'Consolas', monospace;
    font-size: 10pt;
    background: #f4f4f4;
    padding: 1px 3px;
    border-radius: 2px;
  }
  strong { font-weight: 700; }
  em { font-style: italic; color: #444; }
`;

export async function generateResumePdf(
  markdownContent: string,
  outputPath: string
): Promise<void> {
  const dir = dirname(outputPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <style>${CSS}</style>
</head>
<body>
${markdownToHtml(markdownContent)}
</body>
</html>`;

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: outputPath,
      format: 'A4',
      margin: { top: '15mm', bottom: '15mm', left: '12mm', right: '12mm' },
      printBackground: false,
    });
  } finally {
    await browser.close();
  }
}

export function saveTailoredMarkdown(content: string, outputPath: string): void {
  const dir = dirname(outputPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(outputPath, content, 'utf8');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);
}
