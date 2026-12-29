'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import {
  AlignLeft,
  ChevronLeft,
  Cloud,
  CloudOff,
  Download,
  Eye,
  FileText,
  ListTree,
  LoaderCircle,
  LockKeyhole,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../workspace/workspace-provider';
import { useDocument } from './use-document';
import { Toolbar } from './toolbar';
import { ShareDialog } from '../documents/share-dialog';
import { Dialog } from '../ui/dialog';
import { Avatar } from '../ui/avatar';
import { downloadFile } from '../../lib/api';
import { plainText, wordCount } from '../../shared/content';
import { USERS, type RichNode } from '../../shared/types';

export function DocumentEditor({ id }: { id: string }) {
  const { user } = useWorkspace();
  return <DocumentEditorSession key={`${user.id}:${id}`} id={id} />;
}

function DocumentEditorSession({ id }: { id: string }) {
  const { user, documents, loading, navigate, notify, updateDocument, beforeNavigate } =
    useWorkspace();
  const { document, loadError, saveState, saveError, recovered, edit, save, reload, retryLoad } =
    useDocument(id, user.id, !loading, updateDocument);
  const [share, setShare] = useState(false);
  const [outline, setOutline] = useState(true);
  const [focus, setFocus] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leaveDecision = useRef<((leave: boolean) => void) | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [activeHeading, setActiveHeading] = useState<number | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const loadedId = useRef<string | null>(null);
  const contentChange = useRef(edit);
  contentChange.current = edit;
  const readOnly = document?.role === 'viewer';

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: false },
      }),
      Placeholder.configure({ placeholder: 'A thought, a plan, a possibility… Start writing.' }),
    ],
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'document-prose',
        'aria-label': 'Document content',
        role: 'textbox',
        'aria-multiline': 'true',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: current }) => {
      contentChange.current({ content: current.getJSON() as RichNode });
      setEditorVersion((version) => version + 1);
    },
  });

  useEffect(() => {
    if (editor && document && loadedId.current !== `${user.id}:${id}`) {
      editor.commands.setContent(document.content, { emitUpdate: false });
      loadedId.current = `${user.id}:${id}`;
      setEditorVersion((version) => version + 1);
      if (document.title === 'Untitled document') {
        titleRef.current?.focus();
        titleRef.current?.select();
      }
    }
  }, [editor, document, id, user.id]);
  useEffect(() => {
    if (editor) editor.setEditable(!readOnly);
  }, [editor, readOnly]);
  useEffect(() => {
    beforeNavigate.current = async () => {
      const success = await save();
      if (success) return true;
      setLeaving(true);
      return new Promise<boolean>((resolve) => {
        leaveDecision.current = resolve;
      });
    };
    return () => {
      beforeNavigate.current = null;
    };
  }, [beforeNavigate, save, notify]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [save]);
  useEffect(() => {
    if (recovered) notify('Your unsaved draft was recovered from this tab.');
  }, [recovered, notify]);
  useEffect(() => {
    window.document.title = document ? `${document.title} · Folio` : 'Opening document · Folio';
    return () => {
      window.document.title = 'Folio — A little space for big ideas';
    };
  }, [document?.title]);

  const downloadDraft = useCallback(() => {
    if (!document) return;
    // HTML export preserves formatting; TipTap serializes only the supported document schema.
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${document.title.replace(/[<>&"]/g, '')}</title><style>body{font:17px/1.8 Georgia,serif;max-width:760px;margin:60px auto;padding:24px;color:#26303c}h1,h2,h3{line-height:1.3}blockquote{border-left:3px solid #e36b52;padding-left:20px;color:#657080}</style></head><body><h1>${document.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</h1>${editor?.getHTML() ?? ''}</body></html>`;
    downloadFile(`${document.title}.html`, html, 'text/html');
    notify('Downloaded a formatted copy.');
  }, [document, editor, notify]);

  if (loadError)
    return (
      <main id="main-content" className="error-state">
        <span className="empty-icon">
          <LockKeyhole size={30} />
        </span>
        <h1>This page isn’t available.</h1>
        <p>{loadError}</p>
        <div className="error-actions">
          <button className="button button-secondary" onClick={() => void navigate('/')}>
            Back to documents
          </button>
          <button className="button button-primary" onClick={() => void retryLoad()}>
            Try again
          </button>
        </div>
      </main>
    );
  if (!document || !editor || loading)
    return (
      <main id="main-content" className="page-loading">
        <LoaderCircle className="spin" size={23} />
        <span>Making room for your next thought…</span>
      </main>
    );

  const owner = USERS.find((person) => person.id === document.ownerId)!;
  const memberCount = documents.find((item) => item.id === id)?.memberCount ?? document.memberCount;
  const headings = (editor.getJSON().content ?? []).flatMap((node, index) =>
    node.type === 'heading'
      ? [{ text: plainText(node as RichNode), level: Number(node.attrs?.level ?? 2), index }]
      : [],
  );
  const words = wordCount(document.content);
  const characters = plainText(document.content).length;
  const saved = saveState === 'saved';
  const saving = saveState === 'saving' || saveState === 'pending';

  return (
    <main id="main-content" className={`editor-page ${focus ? 'editor-focus' : ''}`}>
      <header className="editor-header">
        <div className="editor-breadcrumb">
          <button
            className="icon-button back-button"
            aria-label="Back to documents"
            onClick={() => void navigate('/')}
          >
            <ChevronLeft size={21} />
          </button>
          <div className="editor-file-icon">
            <FileText size={21} />
          </div>
          <div className="editor-document-info">
            <input
              ref={titleRef}
              className="document-title-input"
              aria-label="Document title"
              value={document.title}
              readOnly={readOnly}
              maxLength={120}
              onChange={(event) => edit({ title: event.target.value })}
              onBlur={() => {
                if (!document.title.trim()) edit({ title: 'Untitled document' });
              }}
            />
            <div>
              <span>{document.role === 'owner' ? 'My documents' : 'Shared with me'}</span>
              <span>·</span>
              <span
                className={`save-status ${!saved && !saving ? 'save-failed' : ''}`}
                role="status"
              >
                {readOnly ? (
                  <>
                    <Eye size={13} />
                    View only
                  </>
                ) : saved ? (
                  <>
                    <Cloud size={14} />
                    All changes saved
                  </>
                ) : saving ? (
                  <>
                    <LoaderCircle size={13} className="spin" />
                    {saveState === 'pending' ? 'Unsaved changes' : 'Saving…'}
                  </>
                ) : (
                  <>
                    <CloudOff size={14} />
                    {saveState === 'conflict' ? 'Newer version available' : 'Changes not saved'}
                  </>
                )}
              </span>
            </div>
          </div>
        </div>
        <div className="editor-header-actions">
          <button
            className="icon-button"
            aria-label={focus ? 'Exit focus mode' : 'Enter focus mode'}
            title="Focus mode"
            onClick={() => setFocus(!focus)}
          >
            {focus ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
          <button className="button button-secondary export-button" onClick={downloadDraft}>
            <Download size={16} />
            Export
          </button>
          <span className="editor-owner-avatar">
            <Avatar user={owner} small />
          </span>
          <button className="button button-primary" onClick={() => setShare(true)}>
            <Users size={17} />
            Share
          </button>
        </div>
      </header>
      <Toolbar editor={editor} readOnly={readOnly} />
      {readOnly && (
        <div className="viewer-banner">
          <Eye size={15} />
          You have view-only access. Ask {owner.name.split(' ')[0]} if you’d like to make changes.
        </div>
      )}
      {saveError && (
        <div className="save-error-banner" role="alert">
          <CloudOff size={19} />
          <div>
            <strong>
              {saveState === 'conflict'
                ? 'Let’s keep everyone’s work safe.'
                : 'Your latest changes haven’t saved.'}
            </strong>
            <p>{saveError}</p>
          </div>
          <div>
            <button className="button button-secondary" onClick={downloadDraft}>
              <Download size={14} />
              Download draft
            </button>
            {saveState === 'conflict' ? (
              <button className="button button-primary" onClick={() => setDiscard(true)}>
                Load latest
              </button>
            ) : (
              <button className="button button-primary" onClick={() => void save()}>
                Retry save
              </button>
            )}
          </div>
        </div>
      )}
      <div className="editor-workspace">
        <div className="editor-canvas">
          <div className="page-ruler" aria-hidden="true">
            <span>1</span>
            <span>2</span>
            <span>3</span>
            <span>4</span>
            <span>5</span>
            <span>6</span>
            <span>7</span>
          </div>
          <article className="document-paper">
            <div className="paper-topline">
              <span>
                FOLIO / {document.role === 'owner' ? 'YOUR WORKSPACE' : 'SHARED WORKSPACE'}
              </span>
              <span>{document.role === 'viewer' ? 'READ ONLY' : 'A WORK IN PROGRESS'}</span>
            </div>
            <EditorContent editor={editor} />
            <div className="paper-bottomline">
              <span>Give your next idea a little room.</span>
              <span>folio.</span>
            </div>
          </article>
          <div className="canvas-note">
            <LockKeyhole size={12} />
            {memberCount > 1
              ? `Shared with ${memberCount - 1} teammate${memberCount > 2 ? 's' : ''}`
              : 'Only you have access'}
            <span>·</span>Revision {document.revision}
          </div>
        </div>
        {outline && (
          <aside className="document-outline">
            <div className="outline-header">
              <span>
                <ListTree size={16} />
                On this page
              </span>
              <button
                className="icon-button"
                aria-label="Hide document outline"
                onClick={() => setOutline(false)}
              >
                <PanelRightClose size={16} />
              </button>
            </div>
            {headings.length ? (
              <nav aria-label="Document outline">
                {headings.map((heading, i) => (
                  <button
                    key={`${heading.index}-${editorVersion}`}
                    className={`outline-item outline-level-${heading.level} ${activeHeading === i ? 'active' : ''}`}
                    onClick={() => {
                      const elements = window.document.querySelectorAll(
                        '.document-prose h1, .document-prose h2, .document-prose h3',
                      );
                      elements[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      setActiveHeading(i);
                    }}
                  >
                    {heading.text || 'Untitled heading'}
                  </button>
                ))}
              </nav>
            ) : (
              <div className="outline-empty">
                <AlignLeft size={23} />
                <p>A little structure goes a long way.</p>
                <span>Add a heading and it will appear here.</span>
              </div>
            )}
            <div className="outline-tip">
              <span className="keyboard-key">⌘</span>
              <strong>Make space for a thought.</strong>
              <p>Use Ctrl / ⌘ + B, I, or U to format as you write.</p>
            </div>
          </aside>
        )}
        {!outline && (
          <button
            className="show-outline icon-button"
            aria-label="Show document outline"
            title="Show outline"
            onClick={() => setOutline(true)}
          >
            <ListTree size={19} />
          </button>
        )}
      </div>
      <footer className="editor-statusbar">
        <span>
          <span className={`status-dot ${!saved && !readOnly ? 'dot-pending' : ''}`} />
          {readOnly
            ? 'Viewing document'
            : saved
              ? 'A little peace of mind. Your work is saved.'
              : 'Your draft is kept in this tab.'}
        </span>
        <span>
          {words.toLocaleString()} words<span>·</span>
          {characters.toLocaleString()} characters<span>·</span>
          {Math.max(1, Math.ceil(words / 200))} min read
        </span>
      </footer>
      {share && <ShareDialog document={document} onClose={() => setShare(false)} />}
      {discard && (
        <Dialog
          title="Open the latest version?"
          description="This replaces your current draft with the last version saved to the server. Download your draft first if you want to keep it."
          onClose={() => setDiscard(false)}
        >
          <div className="dialog-actions">
            <button className="button button-secondary" onClick={downloadDraft}>
              <Download size={16} />
              Download draft
            </button>
            <button
              className="button button-primary"
              onClick={async () => {
                loadedId.current = null;
                await reload();
                setDiscard(false);
              }}
            >
              Load latest version
            </button>
          </div>
        </Dialog>
      )}
      {leaving && (
        <Dialog
          title="Keep a copy before you go."
          description="Your latest changes haven’t reached the server. A recovery draft will remain in this tab, and you can download a formatted copy now."
          onClose={() => {
            setLeaving(false);
            leaveDecision.current?.(false);
          }}
        >
          <div className="dialog-actions">
            <button
              className="button button-secondary"
              onClick={() => {
                setLeaving(false);
                leaveDecision.current?.(false);
              }}
            >
              Stay here
            </button>
            <button
              className="button button-primary"
              onClick={() => {
                downloadDraft();
                setLeaving(false);
                leaveDecision.current?.(true);
              }}
            >
              Download & leave
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
