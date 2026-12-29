import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_DOCUMENT,
  importText,
  plainText,
  validateContent,
  validateTitle,
  wordCount,
} from '../shared/content';

describe('document schema', () => {
  it('accepts empty drafts and strips unknown attributes', () => {
    assert.deepEqual(validateContent(EMPTY_DOCUMENT), EMPTY_DOCUMENT);
    assert.deepEqual(
      validateContent({
        type: 'doc',
        onclick: 'bad()',
        content: [
          {
            type: 'paragraph',
            attrs: { style: 'display:none' },
            content: [
              { type: 'text', text: 'Hello', marks: [{ type: 'bold', attrs: { bad: true } }] },
            ],
          },
        ],
      }),
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Hello', marks: [{ type: 'bold' }] }],
          },
        ],
      },
    );
  });
  it('rejects unsafe links and invalid nesting', () => {
    assert.throws(() =>
      validateContent({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Click',
                marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
              },
            ],
          },
        ],
      }),
    );
    assert.throws(() =>
      validateContent({ type: 'doc', content: [{ type: 'text', text: 'Invalid root child' }] }),
    );
    assert.throws(() =>
      validateContent({
        type: 'doc',
        content: [{ type: 'bulletList', content: [{ type: 'paragraph' }] }],
      }),
    );
  });
  it('counts words across paragraph boundaries', () => {
    const document = importText('note.txt', 'Hello world\nAnother line').content;
    assert.equal(plainText(document), 'Hello world\nAnother line');
    assert.equal(wordCount(document), 4);
  });
  it('normalizes titles and enforces length', () => {
    assert.equal(validateTitle('  A useful title  '), 'A useful title');
    assert.throws(() => validateTitle('a'.repeat(121)));
    assert.throws(() => validateTitle(null));
  });
});

describe('text and Markdown import', () => {
  it('keeps HTML and Markdown literal in plain text files', () => {
    const result = importText('note.txt', '<script>alert(1)</script>\n**Keep the stars**');
    assert.equal(plainText(result.content), '<script>alert(1)</script>\n**Keep the stars**');
    assert.equal(result.content.content?.[1].content?.[0].marks, undefined);
  });
  it('supports headings, lists, bold, italic, and inline code', () => {
    const document = importText(
      'NOTES.MD',
      '## Notes\r\n1. **One**\r\n2. *Two*\r\n\r\n`three`',
    ).content;
    assert.equal(document.content?.[0].attrs?.level, 2);
    assert.equal(document.content?.[1].type, 'orderedList');
    assert.equal(document.content?.[1].content?.length, 2);
    assert.equal(document.content?.[3].content?.[0].marks?.[0].type, 'code');
  });
  it('imports empty files into valid editable documents', () => {
    assert.deepEqual(importText('empty.txt', '').content, EMPTY_DOCUMENT);
  });
  it('rejects binary-looking data and excessive structure', () => {
    assert.throws(() => importText('file.txt', 'hello\u0000world'));
    let node: unknown = { type: 'paragraph' };
    for (let i = 0; i < 20; i++) node = { type: 'blockquote', content: [node] };
    assert.throws(() => validateContent({ type: 'doc', content: [node] }));
  });
});
