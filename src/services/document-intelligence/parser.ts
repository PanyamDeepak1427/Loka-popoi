import { DocumentSection } from './schema';

export interface ParsedDocumentInput {
  fileName: string;
  format: 'pdf' | 'docx' | 'txt' | 'md' | 'json';
  rawText: string;
  pages?: { pageNumber: number; text: string }[];
}

export interface ParsedDocumentOutline {
  totalPages: number;
  totalCharacters: number;
  sections: DocumentSection[];
  outline: { id: string; heading: string; level: number; pageRef?: string }[];
}

function detectHeadingLevel(line: string): { isHeading: boolean; level: number; cleanHeading: string } {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 140) {
    return { isHeading: false, level: 2, cleanHeading: '' };
  }

  // Markdown heading (#, ##, ###)
  const mdMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
  if (mdMatch) {
    return { isHeading: true, level: mdMatch[1].length, cleanHeading: mdMatch[2].trim() };
  }

  // Numbered section heading: 1., 1.2, 2.3.1 Title
  const numMatch = trimmed.match(/^(\d+(?:\.\d+){0,3})[.)]?\s+([A-Z][A-Za-z0-9\s/&(),\-:]{2,100})$/);
  if (numMatch && !trimmed.endsWith('.')) {
    const depth = Math.min(4, numMatch[1].split('.').length);
    return { isHeading: true, level: depth, cleanHeading: `${numMatch[1]} ${numMatch[2].trim()}` };
  }

  // All-caps or Title Case short standalone heading ending with optional colon
  if (
    /^[A-Z][A-Z0-9\s/&\-]{3,60}:?$/.test(trimmed) &&
    trimmed.split(/\s+/).length <= 8
  ) {
    return { isHeading: true, level: 2, cleanHeading: trimmed.replace(/:$/, '') };
  }

  // Module / Portal / Phase / Feature prefix
  if (/^(?:Module|Portal|Role|Section|Feature|Epic|Screen|Page)\s+\d*[:\-]\s*.+/i.test(trimmed)) {
    return { isHeading: true, level: 2, cleanHeading: trimmed };
  }

  return { isHeading: false, level: 2, cleanHeading: '' };
}

/**
 * Splits a multi-page PRD into semantically meaningful sections while preserving
 * headings, tables, lists, key-value labels, parent-child section links, and page refs.
 */
export function parseDocumentIntoSections(input: ParsedDocumentInput): ParsedDocumentOutline {
  const pages =
    input.pages && input.pages.length > 0
      ? input.pages
      : [{ pageNumber: 1, text: input.rawText }];

  const totalPages = pages.length;
  const totalCharacters = input.rawText.length;
  const sections: DocumentSection[] = [];
  const stack: { id: string; level: number }[] = [];

  let current: DocumentSection = {
    id: 'sec-1',
    heading: 'Overview & Introduction',
    level: 1,
    parentSectionId: null,
    pageStart: 1,
    pageEnd: 1,
    tables: [],
    lists: [],
    labels: {},
    content: '',
  };

  const flushCurrent = () => {
    if (current.content.trim() || current.tables.length > 0 || current.lists.length > 0) {
      current.content = current.content.trim();
      sections.push(current);
    }
  };

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const headingInfo = detectHeadingLevel(line);
      if (headingInfo.isHeading) {
        flushCurrent();
        while (stack.length > 0 && stack[stack.length - 1].level >= headingInfo.level) {
          stack.pop();
        }
        const parentId = stack.length > 0 ? stack[stack.length - 1].id : null;
        const nextId = `sec-${sections.length + 1}`;
        stack.push({ id: nextId, level: headingInfo.level });

        current = {
          id: nextId,
          heading: headingInfo.cleanHeading,
          level: headingInfo.level,
          parentSectionId: parentId,
          pageStart: page.pageNumber,
          pageEnd: page.pageNumber,
          tables: [],
          lists: [],
          labels: {},
          content: '',
        };
        continue;
      }

      current.pageEnd = page.pageNumber;

      // Preserve Markdown/pipe tables or tab-delimited rows
      if ((line.includes('|') && line.split('|').length >= 3) || line.includes('\t')) {
        current.tables.push(line);
      }

      // Preserve numbered & bullet lists
      if (/^(?:[-*•]|\d+[.)])\s+/.test(line)) {
        current.lists.push(line);
      }

      // Preserve key-value labels (e.g., "Role: Buyer", "Priority: High", "Route: /rfq")
      const labelMatch = line.match(/^([A-Za-z][A-Za-z0-9\s/]{1,28}):\s+(.{1,200})$/);
      if (labelMatch) {
        current.labels[labelMatch[1].trim()] = labelMatch[2].trim();
      }

      current.content += `${line}\n`;
    }
  }

  flushCurrent();

  // If a section is huge (> 6000 chars), split into sub-chunks so no requirement is truncated
  const normalizedSections: DocumentSection[] = [];
  for (const sec of sections) {
    if (sec.content.length <= 6000) {
      normalizedSections.push(sec);
      continue;
    }
    const paragraphs = sec.content.split(/\n+/);
    let chunk = '';
    let part = 1;
    for (const para of paragraphs) {
      if ((chunk + '\n' + para).length > 5500 && chunk.trim()) {
        normalizedSections.push({
          ...sec,
          id: `${sec.id}-p${part}`,
          heading: part === 1 ? sec.heading : `${sec.heading} (Part ${part})`,
          content: chunk.trim(),
        });
        part++;
        chunk = para;
      } else {
        chunk += (chunk ? '\n' : '') + para;
      }
    }
    if (chunk.trim()) {
      normalizedSections.push({
        ...sec,
        id: `${sec.id}-p${part}`,
        heading: part === 1 ? sec.heading : `${sec.heading} (Part ${part})`,
        content: chunk.trim(),
      });
    }
  }

  const finalSections =
    normalizedSections.length > 0
      ? normalizedSections
      : [
          {
            id: 'sec-1',
            heading: 'Document Content',
            level: 1,
            parentSectionId: null,
            pageStart: 1,
            pageEnd: totalPages,
            tables: [],
            lists: [],
            labels: {},
            content: input.rawText.trim(),
          },
        ];

  const outline = finalSections.map((s) => ({
    id: s.id,
    heading: s.heading,
    level: s.level,
    pageRef:
      s.pageStart && s.pageEnd
        ? s.pageStart === s.pageEnd
          ? `p.${s.pageStart}`
          : `p.${s.pageStart}-${s.pageEnd}`
        : undefined,
  }));

  return { totalPages, totalCharacters, sections: finalSections, outline };
}
