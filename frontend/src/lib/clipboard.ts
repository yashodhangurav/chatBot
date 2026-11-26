'use client';

function formatTableAsCleanPlainText(tableEl: HTMLTableElement): string {
  const rows: string[][] = [];
  const trEls = Array.from(tableEl.querySelectorAll('tr'));
  for (const tr of trEls) {
    const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) =>
      (cell.textContent || '').replace(/\s+/g, ' ').trim()
    );
    if (cells.length > 0) {
      rows.push(cells);
    }
  }
  if (rows.length === 0) return '';

  const colCount = Math.max(...rows.map((r) => r.length));
  const widths = new Array<number>(colCount).fill(0);
  for (const row of rows) {
    for (let c = 0; c < row.length; c++) {
      widths[c] = Math.max(widths[c], row[c].length);
    }
  }

  return rows
    .map((row) =>
      row
        .map((cell, idx) => (idx < row.length - 1 ? cell.padEnd(widths[idx] + 3, ' ') : cell))
        .join('')
        .trimEnd()
    )
    .join('\n');
}

function serializeInlinePlain(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return '\n';
  return Array.from(el.childNodes).map(serializeInlinePlain).join('');
}

function serializeBlockPlain(node: Node, listDepth = 0): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\s+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'table') {
    return formatTableAsCleanPlainText(el as HTMLTableElement);
  }

  // Handle table wrapper div
  if (tag === 'div' && el.children.length === 1 && el.firstElementChild?.tagName.toLowerCase() === 'table') {
    return formatTableAsCleanPlainText(el.firstElementChild as HTMLTableElement);
  }

  if (tag === 'pre') {
    const codeText = (el.textContent || '').replace(/\n+$/, '');
    return codeText;
  }

  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
    return serializeInlinePlain(el).replace(/\s+/g, ' ').trim();
  }

  if (tag === 'p') {
    return serializeInlinePlain(el).replace(/[ \t]+/g, ' ').trim();
  }

  if (tag === 'blockquote') {
    const inner = Array.from(el.childNodes)
      .map((child) => serializeBlockPlain(child, listDepth))
      .filter(Boolean)
      .join('\n');
    return inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
  }

  if (tag === 'ul' || tag === 'ol') {
    const indent = '  '.repeat(listDepth);
    const items = Array.from(el.children).filter(
      (child) => child.tagName.toLowerCase() === 'li'
    );
    return items
      .map((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
        const parts: string[] = [];
        for (const child of Array.from(li.childNodes)) {
          const childTag =
            child.nodeType === Node.ELEMENT_NODE ? (child as HTMLElement).tagName.toLowerCase() : '';
          if (childTag === 'ul' || childTag === 'ol') {
            parts.push('\n' + serializeBlockPlain(child, listDepth + 1));
          } else {
            parts.push(serializeInlinePlain(child));
          }
        }
        const combined = parts.join('').replace(/[ \t]+\n/g, '\n').trim();
        return `${indent}${prefix}${combined}`;
      })
      .join('\n');
  }

  if (tag === 'hr') {
    return '';
  }

  // CodeBlock wrapper or generic container
  const childBlocks = Array.from(el.childNodes)
    .map((child) => serializeBlockPlain(child, listDepth))
    .filter((s) => s.trim() !== '');
  return childBlocks.join('\n\n');
}

function buildSanitizedRichHtml(sourceRoot: HTMLElement): { html: string; plain: string } {
  const clone = sourceRoot.cloneNode(true) as HTMLElement;

  // Strip UI controls / code headers so "Copy code" labels never leak into pasted text
  clone
    .querySelectorAll('[data-clipboard-ignore="true"], button, [role="button"]')
    .forEach((node) => node.remove());

  // Unwrap wrapper divs around <table> or single <pre> blocks so Apple Notes / Word detect native tables
  clone.querySelectorAll('table').forEach((table) => {
    const parent = table.parentElement;
    if (parent && parent !== clone && parent.tagName.toLowerCase() === 'div' && parent.children.length === 1) {
      parent.replaceWith(table);
    }
  });

  // Unwrap CodeBlock wrapper divs containing only <pre>
  clone.querySelectorAll('pre').forEach((pre) => {
    // Strip Prism syntax span styling inside code blocks so colors adapt natively to light/dark Notes
    const rawCode = pre.textContent || '';
    const cleanCode = document.createElement('code');
    cleanCode.textContent = rawCode.replace(/\n$/, '');
    pre.innerHTML = '';
    pre.appendChild(cleanCode);

    const parent = pre.parentElement;
    if (parent && parent !== clone && parent.tagName.toLowerCase() === 'div' && parent.children.length === 1) {
      parent.replaceWith(pre);
    }
  });

  // Clean classes and apply portable semantic styles for Apple Notes / Docs / Word
  const applyCleanStyles = (el: HTMLElement) => {
    const tag = el.tagName.toLowerCase();
    el.removeAttribute('class');

    if (tag === 'table') {
      el.setAttribute(
        'style',
        'border-collapse: collapse; margin: 10px 0; font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 14px;'
      );
    } else if (tag === 'th') {
      el.setAttribute(
        'style',
        'border: 1px solid #d1d5db; padding: 6px 10px; text-align: left; font-weight: 600;'
      );
    } else if (tag === 'td') {
      el.setAttribute('style', 'border: 1px solid #d1d5db; padding: 6px 10px; text-align: left;');
    } else if (tag === 'pre') {
      el.setAttribute(
        'style',
        'font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; background-color: #f4f4f5; padding: 10px 12px; border-radius: 6px; white-space: pre-wrap; margin: 10px 0;'
      );
    } else if (tag === 'code' && el.parentElement?.tagName.toLowerCase() !== 'pre') {
      el.setAttribute(
        'style',
        'font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 0.92em; background-color: #f4f4f5; padding: 1px 4px; border-radius: 4px;'
      );
    } else if (tag === 'blockquote') {
      el.setAttribute(
        'style',
        'border-left: 3px solid #9ca3af; padding-left: 12px; margin: 10px 0;'
      );
    }

    Array.from(el.children).forEach((child) => {
      if (child instanceof HTMLElement) applyCleanStyles(child);
    });
  };

  applyCleanStyles(clone);

  const blocks: string[] = [];
  for (const child of Array.from(clone.childNodes)) {
    const text = serializeBlockPlain(child, 0).trim();
    if (text) blocks.push(text);
  }
  const plain = blocks.join('\n\n');
  const html = `<meta charset="utf-8">${clone.innerHTML}`;

  return { html, plain };
}

export function handleMarkdownSelectionCopy(e: React.ClipboardEvent<HTMLElement>): void {
  if (typeof window === 'undefined') return;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;

  try {
    const tempRoot = document.createElement('div');
    for (let i = 0; i < selection.rangeCount; i++) {
      tempRoot.appendChild(selection.getRangeAt(i).cloneContents());
    }
    const { html, plain } = buildSanitizedRichHtml(tempRoot);
    if (!plain.trim() && !html.trim()) return;

    e.preventDefault();
    e.clipboardData.setData('text/html', html);
    e.clipboardData.setData('text/plain', plain || selection.toString());
  } catch {
    // Allow default browser copy on unexpected range failures
  }
}

export function markdownToCleanPlainText(rawMarkdown: string): string {
  return rawMarkdown
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?:;]|$)/g, '$1$2')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|[.,!?:;]|$)/g, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^\|(?:\s*:?-{2,}:?\s*\|)+\s*$/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function copyFormattedMessageContent(
  renderedContainer: HTMLElement | null,
  rawMarkdown: string
): Promise<void> {
  if (renderedContainer && typeof document !== 'undefined') {
    const { html, plain } = buildSanitizedRichHtml(renderedContainer);
    const cleanPlain = plain || markdownToCleanPlainText(rawMarkdown);

    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      try {
        const item = new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([cleanPlain], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
        return;
      } catch {
        // Fallback below when ClipboardItem write fails
      }
    }

    await navigator.clipboard.writeText(cleanPlain);
    return;
  }

  await navigator.clipboard.writeText(markdownToCleanPlainText(rawMarkdown));
}
