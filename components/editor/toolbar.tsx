'use client';

import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import {
  Bold,
  ChevronDown,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Underline,
  Undo2,
} from 'lucide-react';

export function Toolbar({ editor, readOnly }: { editor: Editor; readOnly: boolean }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      blockquote: current.isActive('blockquote'),
      heading: current.isActive('heading', { level: 1 })
        ? '1'
        : current.isActive('heading', { level: 2 })
          ? '2'
          : current.isActive('heading', { level: 3 })
            ? '3'
            : 'p',
      undo: current.can().undo(),
      redo: current.can().redo(),
    }),
  });
  return (
    <div
      className="editor-toolbar"
      role="toolbar"
      aria-label="Text formatting"
      onMouseDown={(event) => {
        // Keep the selection and caret in the document when clicking formatting buttons.
        if ((event.target as HTMLElement).closest('button')) event.preventDefault();
      }}
    >
      <div className="toolbar-group">
        <button
          className="tool-button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          disabled={readOnly || !state.undo}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 size={17} />
        </button>
        <button
          className="tool-button"
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          disabled={readOnly || !state.redo}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 size={17} />
        </button>
      </div>
      <div className="toolbar-group">
        <label className="heading-select">
          <select
            aria-label="Text style"
            value={state.heading}
            disabled={readOnly}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'p') editor.chain().focus().setParagraph().run();
              else
                editor
                  .chain()
                  .focus()
                  .toggleHeading({ level: Number(value) as 1 | 2 | 3 })
                  .run();
            }}
          >
            <option value="p">Normal text</option>
            <option value="1">Heading 1</option>
            <option value="2">Heading 2</option>
            <option value="3">Heading 3</option>
          </select>
          <ChevronDown size={13} />
        </label>
      </div>
      <div className="toolbar-group">
        {[
          {
            label: 'Bold',
            title: 'Bold (Ctrl+B)',
            icon: Bold,
            active: state.bold,
            action: () => editor.chain().focus().toggleBold().run(),
          },
          {
            label: 'Italic',
            title: 'Italic (Ctrl+I)',
            icon: Italic,
            active: state.italic,
            action: () => editor.chain().focus().toggleItalic().run(),
          },
          {
            label: 'Underline',
            title: 'Underline (Ctrl+U)',
            icon: Underline,
            active: state.underline,
            action: () => editor.chain().focus().toggleUnderline().run(),
          },
        ].map((tool) => (
          <button
            key={tool.label}
            className={`tool-button ${tool.active ? 'active' : ''}`}
            title={tool.title}
            aria-label={tool.label}
            aria-pressed={tool.active}
            disabled={readOnly}
            onClick={tool.action}
          >
            <tool.icon size={17} />
          </button>
        ))}
      </div>
      <div className="toolbar-group">
        {[
          {
            label: 'Bulleted list',
            icon: List,
            active: state.bulletList,
            action: () => editor.chain().focus().toggleBulletList().run(),
          },
          {
            label: 'Numbered list',
            icon: ListOrdered,
            active: state.orderedList,
            action: () => editor.chain().focus().toggleOrderedList().run(),
          },
          {
            label: 'Blockquote',
            icon: Quote,
            active: state.blockquote,
            action: () => editor.chain().focus().toggleBlockquote().run(),
          },
        ].map((tool) => (
          <button
            key={tool.label}
            className={`tool-button ${tool.active ? 'active' : ''}`}
            title={tool.label}
            aria-label={tool.label}
            aria-pressed={tool.active}
            disabled={readOnly}
            onClick={tool.action}
          >
            <tool.icon size={18} />
          </button>
        ))}
      </div>
      <div className="toolbar-group">
        <button
          className="tool-button"
          title="Clear formatting"
          aria-label="Clear formatting"
          disabled={readOnly}
          onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
        >
          <RemoveFormatting size={18} />
        </button>
      </div>
      <span className="toolbar-hint">
        {readOnly ? 'View only' : 'A little focus goes a long way.'}
      </span>
    </div>
  );
}
