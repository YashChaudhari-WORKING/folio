import type { RichNode } from './types';

export const EMPTY_DOCUMENT: RichNode = { type: 'doc', content: [{ type: 'paragraph' }] };
export const MAX_IMPORT_BYTES = 256 * 1024;
export const MAX_TITLE_LENGTH = 120;
const blockTypes = new Set([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
]);
const leafTypes = new Set(['text', 'hardBreak']);
const markTypes = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link']);

export class ValidationError extends Error {}

export function validateTitle(value: unknown): string {
  if (typeof value !== 'string' || !value.trim())
    throw new ValidationError('Give your document a title.');
  if (value.trim().length > MAX_TITLE_LENGTH)
    throw new ValidationError('Titles can be up to 120 characters.');
  return value.trim();
}

// Store a small, explicit rich-text schema. Raw HTML never enters storage.
export function validateContent(input: unknown): RichNode {
  let nodes = 0;
  let characters = 0;
  function visit(value: unknown, depth: number, parent?: string): RichNode {
    if (depth > 16 || ++nodes > 20000) throw new ValidationError('This document is too complex.');
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new ValidationError('Invalid document structure.');
    const item = value as RichNode;
    if (
      typeof item.type !== 'string' ||
      !(
        blockTypes.has(item.type) ||
        leafTypes.has(item.type) ||
        (depth === 0 && item.type === 'doc')
      )
    ) {
      throw new ValidationError('Unsupported document formatting.');
    }
    if (depth === 0 && item.type !== 'doc') throw new ValidationError('Expected a document.');
    if (parent === 'doc' && !blockTypes.has(item.type))
      throw new ValidationError('A document must contain paragraphs or blocks.');
    if (['bulletList', 'orderedList'].includes(parent ?? '') && item.type !== 'listItem')
      throw new ValidationError('Lists must contain list items.');
    if (['listItem', 'blockquote'].includes(parent ?? '') && !blockTypes.has(item.type))
      throw new ValidationError('This block must contain paragraphs or blocks.');
    if (item.type === 'listItem' && !['bulletList', 'orderedList'].includes(parent ?? ''))
      throw new ValidationError('List items must belong to a list.');
    if (['paragraph', 'heading'].includes(parent ?? '') && !leafTypes.has(item.type))
      throw new ValidationError('Invalid inline content.');
    if (parent === 'codeBlock' && item.type !== 'text')
      throw new ValidationError('Invalid code block.');
    const result: RichNode = { type: item.type };
    if (item.type === 'text') {
      if (typeof item.text !== 'string' || item.text.length === 0)
        throw new ValidationError('Invalid text.');
      characters += item.text.length;
      if (characters > 500000)
        throw new ValidationError('Documents can contain up to 500,000 characters.');
      result.text = item.text;
    }
    if (item.type === 'heading') {
      const level = item.attrs?.level;
      if (![1, 2, 3].includes(Number(level))) throw new ValidationError('Use heading levels 1–3.');
      result.attrs = { level: Number(level) };
    }
    if (item.type === 'orderedList') {
      const start = item.attrs?.start ?? 1;
      if (!Number.isInteger(start) || Number(start) < 1 || Number(start) > 9999)
        throw new ValidationError('Invalid list numbering.');
      result.attrs = { start };
    }
    if (item.marks !== undefined) {
      if (item.type !== 'text' || !Array.isArray(item.marks) || item.marks.length > 6)
        throw new ValidationError('Invalid text formatting.');
      result.marks = item.marks.map((mark) => {
        if (!mark || !markTypes.has(mark.type))
          throw new ValidationError('Unsupported text formatting.');
        if (mark.type === 'link') {
          const href = mark.attrs?.href;
          if (
            typeof href !== 'string' ||
            !/^(https?:\/\/|mailto:)/i.test(href) ||
            href.length > 2048
          )
            throw new ValidationError('Use an http, https, or email link.');
          return { type: 'link', attrs: { href, target: '_blank', rel: 'noopener noreferrer' } };
        }
        return { type: mark.type };
      });
    }
    if (item.content !== undefined) {
      if (
        !Array.isArray(item.content) ||
        leafTypes.has(item.type) ||
        item.type === 'horizontalRule'
      )
        throw new ValidationError('Invalid document content.');
      result.content = item.content.map((child) => visit(child, depth + 1, item.type));
    }
    if (
      ['doc', 'bulletList', 'orderedList', 'listItem', 'blockquote'].includes(item.type) &&
      !result.content?.length
    )
      throw new ValidationError('This block needs content.');
    if (item.type === 'listItem' && result.content?.[0]?.type !== 'paragraph')
      throw new ValidationError('List items must begin with a paragraph.');
    return result;
  }
  return visit(input, 0);
}

export function plainText(node: RichNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  return (node.content ?? [])
    .map(plainText)
    .join(
      ['doc', 'bulletList', 'orderedList', 'listItem', 'blockquote'].includes(node.type)
        ? '\n'
        : '',
    );
}
export function wordCount(node: RichNode): number {
  return plainText(node).trim().split(/\s+/).filter(Boolean).length;
}

function inline(text: string): RichNode[] {
  const nodes: RichNode[] = [];
  const tokens = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|`([^`]+)`)/g;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    if (match.index! > start) nodes.push({ type: 'text', text: text.slice(start, match.index) });
    nodes.push({
      type: 'text',
      text: match[2] ?? match[3] ?? match[4] ?? match[5],
      marks: [{ type: match[2] || match[3] ? 'bold' : match[4] ? 'italic' : 'code' }],
    });
    start = match.index! + match[0].length;
  }
  if (start < text.length) nodes.push({ type: 'text', text: text.slice(start) });
  return nodes;
}

export function importText(filename: string, text: string): { title: string; content: RichNode } {
  const isMarkdown = /\.md$/i.test(filename);
  if (!/\.(txt|md)$/i.test(filename)) throw new ValidationError('Choose a .txt or .md file.');
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES)
    throw new ValidationError('Files must be 256 KB or smaller.');
  if (text.includes('\u0000')) throw new ValidationError('Choose a UTF-8 text file.');
  const blocks: RichNode[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = isMarkdown && line.match(/^(#{1,3})\s+(.+)$/);
    const bullet = isMarkdown && line.match(/^[-*+]\s+(.+)$/);
    const numbered = isMarkdown && line.match(/^\d+[.)]\s+(.+)$/);
    if (heading)
      blocks.push({
        type: 'heading',
        attrs: { level: heading[1].length },
        content: inline(heading[2]),
      });
    else if (bullet || numbered) {
      const type = bullet ? 'bulletList' : 'orderedList';
      const match = bullet || numbered;
      const listItem: RichNode = {
        type: 'listItem',
        content: [{ type: 'paragraph', content: inline(match ? match[1] : '') }],
      };
      const previous = blocks.at(-1);
      if (previous?.type === type) previous.content!.push(listItem);
      else blocks.push({ type, content: [listItem] });
    } else
      blocks.push({
        type: 'paragraph',
        ...(line ? { content: isMarkdown ? inline(line) : [{ type: 'text', text: line }] } : {}),
      });
  }
  return {
    title:
      filename
        .replace(/\.(txt|md)$/i, '')
        .trim()
        .slice(0, MAX_TITLE_LENGTH) || 'Imported document',
    content: validateContent({ type: 'doc', content: blocks }),
  };
}
