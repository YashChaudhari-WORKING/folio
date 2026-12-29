'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlignLeft,
  Check,
  ChevronDown,
  Clock3,
  FilePlus2,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  LoaderCircle,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../workspace/workspace-provider';
import { Avatar } from '../ui/avatar';
import { api, relativeTime } from '../../lib/api';
import { MAX_IMPORT_BYTES } from '../../shared/content';
import { USERS, type Document, type DocumentSummary, type RichNode } from '../../shared/types';

const templates: {
  title: string;
  description: string;
  label: string;
  accent: string;
  content?: RichNode;
}[] = [
  {
    title: 'Blank document',
    description: 'A fresh start for anything.',
    label: 'Start from scratch',
    accent: 'coral',
  },
  {
    title: 'Project brief',
    description: 'Give your next idea direction.',
    label: 'Make a plan',
    accent: 'blue',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'The next big thing' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'A clear starting point for a project worth doing.' }],
        },
        ...[
          'The opportunity',
          'Who we’re building for',
          'What success looks like',
          'Scope and milestones',
          'Open questions',
        ].flatMap((title) => [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: title }] },
          { type: 'paragraph' },
        ]),
      ],
    },
  },
  {
    title: 'Meeting notes',
    description: 'Less forgetting. More doing.',
    label: 'Get on the same page',
    accent: 'purple',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Let’s get on the same page' }],
        },
        ...['Who’s here', 'What we’re talking about', 'Decisions', 'Next steps'].flatMap(
          (title) => [
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: title }] },
            { type: 'paragraph' },
          ],
        ),
      ],
    },
  },
];

function DocumentCard({
  document,
  index,
  onOpen,
}: {
  document: DocumentSummary;
  index: number;
  onOpen: () => void;
}) {
  const owner = USERS.find((user) => user.id === document.ownerId)!;
  return (
    <button className="document-card" onClick={onOpen} aria-label={`Open ${document.title}`}>
      <div
        className={`document-preview preview-${['coral', 'blue', 'purple', 'green'][index % 4]}`}
      >
        <span className="preview-file-icon">
          <FileText size={15} />
        </span>
        <div className="preview-page">
          <span className="preview-kicker">
            {document.role === 'owner' ? 'FROM YOUR WORKSPACE' : 'BETTER TOGETHER'}
          </span>
          <h3>{document.title}</h3>
          <p>{document.preview || 'Every good idea starts somewhere.'}</p>
          <i />
          <i />
          <i />
        </div>
        <span className="preview-open">
          Open document <ChevronDown size={13} />
        </span>
      </div>
      <div className="document-card-details">
        <h3>{document.title}</h3>
        <div className="document-card-meta">
          <span>
            <Clock3 size={13} />
            {relativeTime(document.updatedAt)}
          </span>
          <span className={`ownership-badge ${document.role === 'owner' ? '' : 'badge-shared'}`}>
            {document.role === 'owner' ? (
              'Owned by you'
            ) : (
              <>
                <Users size={12} />
                Shared
              </>
            )}
          </span>
        </div>
        <div className="document-card-footer">
          <span>
            <Avatar user={owner} small />
            <span>{document.role === 'owner' ? 'You' : owner.name.split(' ')[0]}</span>
            {document.memberCount > 1 && (
              <span className="extra-member">+{document.memberCount - 1}</span>
            )}
          </span>
          <span>{document.wordCount} words</span>
        </div>
      </div>
    </button>
  );
}

export function Dashboard() {
  const { user, documents, loading, error, refresh, navigate, notify, updateDocument } =
    useWorkspace();
  const params = useSearchParams();
  const filter = ['owned', 'shared'].includes(params.get('filter') ?? '')
    ? params.get('filter')!
    : 'all';
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('updated');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [busy, setBusy] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        searchInput.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = useMemo(
    () =>
      documents
        .filter(
          (doc) =>
            (filter === 'all' ||
              (filter === 'owned' ? doc.role === 'owner' : doc.role !== 'owner')) &&
            `${doc.title} ${doc.preview}`
              .toLocaleLowerCase()
              .includes(query.toLocaleLowerCase().trim()),
        )
        .sort((a, b) =>
          sort === 'title'
            ? a.title.localeCompare(b.title)
            : sort === 'created'
              ? b.createdAt.localeCompare(a.createdAt)
              : b.updatedAt.localeCompare(a.updatedAt),
        ),
    [documents, filter, query, sort],
  );

  async function create(template = templates[0]) {
    if (busy) return;
    setBusy(template.title);
    try {
      const { document } = await api<{ document: Document }>('/documents', user.id, {
        method: 'POST',
        body: JSON.stringify({
          title: template.content ? template.title : 'Untitled document',
          content: template.content,
        }),
      });
      updateDocument(document);
      await navigate(`/documents/${document.id}`);
    } catch (failure) {
      notify(
        failure instanceof Error ? failure.message : 'Could not create your document.',
        'error',
      );
    } finally {
      setBusy(null);
    }
  }

  async function importFile(file?: File) {
    if (!file || busy) return;
    if (!/\.(txt|md)$/i.test(file.name)) {
      notify('Choose a .txt or .md file.', 'error');
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      notify('Files must be 256 KB or smaller.', 'error');
      return;
    }
    setBusy('import');
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const { document } = await api<{ document: Document }>('/import', user.id, {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, text }),
      });
      updateDocument(document);
      notify(`Imported ${file.name}`);
      await navigate(`/documents/${document.id}`);
    } catch (failure) {
      notify(
        failure instanceof TypeError
          ? 'Choose a valid UTF-8 text file.'
          : failure instanceof Error
            ? failure.message
            : 'Could not import this file.',
        'error',
      );
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  const heading =
    filter === 'owned'
      ? 'Your ideas, all in one place.'
      : filter === 'shared'
        ? 'Better on the same page.'
        : 'Room for your next big idea.';

  return (
    <>
      <header className="workspace-topbar">
        <div className="breadcrumb">
          <FolderOpen size={16} />
          <span>Workspace</span>
          <span>/</span>
          <strong>
            {filter === 'shared'
              ? 'Shared with me'
              : filter === 'owned'
                ? 'Owned by me'
                : 'All documents'}
          </strong>
        </div>
        <span className="topbar-note">
          <span className="status-dot" />
          Your own demo workspace
        </span>
      </header>
      <main id="main-content" className="dashboard">
        <div className="dashboard-heading">
          <div>
            <div className="eyebrow">A LITTLE SPACE. A LOT OF POSSIBILITY.</div>
            <h1>{heading}</h1>
            <p>Good to see you, {user.name.split(' ')[0]}. Pick up a thought or start a new one.</p>
          </div>
          <div className="heading-actions">
            <button
              className="button button-secondary"
              disabled={!!busy || loading || !!error}
              onClick={() => fileInput.current?.click()}
            >
              {busy === 'import' ? (
                <LoaderCircle className="spin" size={17} />
              ) : (
                <Upload size={17} />
              )}
              Import file
            </button>
            <button
              className="button button-primary"
              disabled={!!busy || loading || !!error}
              onClick={() => void create()}
            >
              {busy === 'Blank document' ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <Plus size={18} />
              )}
              New document
            </button>
          </div>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".txt,.md,text/plain,text/markdown"
          className="visually-hidden"
          aria-label="Import a text or Markdown file"
          onChange={(event) => void importFile(event.target.files?.[0])}
        />
        {filter === 'all' && !query && (
          <section className="welcome-banner">
            <div>
              <span className="banner-label">
                <span className="tiny-brand">f</span>LESS FRICTION. MORE FLOW.
              </span>
              <h2>
                A home for your team’s
                <br />
                next chapter.
              </h2>
              <p>
                From the first rough note to the final shared plan.
                <br className="desktop-break" /> Make something worth putting into words.
              </p>
              <span className="banner-footer">
                <Check size={14} />
                Automatically saved. Thoughtfully shared.
              </span>
            </div>
            <div className="banner-art" aria-hidden="true">
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <span className="art-dot dot-one" />
              <span className="art-dot dot-two" />
              <div className="art-paper paper-back">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="art-paper paper-front">
                <span className="paper-symbol">
                  f<span>.</span>
                </span>
                <strong>
                  Every idea
                  <br />
                  starts here.
                </strong>
                <span />
                <span />
                <span />
                <div className="paper-check">
                  <Check size={17} />
                </div>
              </div>
              <div className="art-tag">
                <Users size={15} />
                <span>Made for together.</span>
                <span className="art-tag-avatar">L</span>
              </div>
            </div>
          </section>
        )}
        {filter === 'all' && !query && (
          <section className="start-section" aria-labelledby="start-heading">
            <div className="section-heading">
              <h2 id="start-heading">Start with a little inspiration</h2>
              <span>A head start, without the blank-page feeling.</span>
            </div>
            <div className="template-grid">
              {templates.map((template, index) => (
                <button
                  className="template-card"
                  key={template.title}
                  disabled={!!busy || loading || !!error}
                  onClick={() => void create(template)}
                >
                  <span className={`template-icon template-${template.accent}`}>
                    {index === 0 ? (
                      <Plus size={23} />
                    ) : index === 1 ? (
                      <AlignLeft size={22} />
                    ) : (
                      <Users size={22} />
                    )}
                  </span>
                  <span>
                    <strong>{template.title}</strong>
                    <small>{template.description}</small>
                  </span>
                  <span className="template-add">
                    {busy === template.title ? (
                      <LoaderCircle size={17} className="spin" />
                    ) : (
                      <Plus size={17} />
                    )}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        <section className="documents-section" aria-labelledby="documents-heading">
          <div className="documents-heading">
            <div>
              <h2 id="documents-heading">
                {filter === 'shared'
                  ? 'Shared with you'
                  : filter === 'owned'
                    ? 'Your documents'
                    : 'Your workspace'}
                <span className="count-pill">{filtered.length}</span>
              </h2>
              <p>
                {filter === 'shared'
                  ? 'The work you’re part of. The people you’re building with.'
                  : 'A few thoughts in progress. All right where you left them.'}
              </p>
            </div>
            <div className="document-controls">
              <label className="search-field">
                <Search size={17} />
                <input
                  ref={searchInput}
                  aria-label="Search documents"
                  placeholder="Find a document…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query ? (
                  <button
                    className="icon-button"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                  >
                    <X size={14} />
                  </button>
                ) : (
                  <kbd>⌘ K</kbd>
                )}
              </label>
              <div className="view-toggle" role="group" aria-label="Document layout">
                <button
                  aria-label="Grid view"
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                  className={view === 'grid' ? 'selected' : ''}
                >
                  <LayoutGrid size={17} />
                </button>
                <button
                  aria-label="List view"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                  className={view === 'list' ? 'selected' : ''}
                >
                  <List size={18} />
                </button>
              </div>
            </div>
          </div>
          <div className="document-filterbar">
            <div className="filter-chips" aria-label="Filter documents">
              {[
                { id: 'all', label: 'All documents' },
                { id: 'owned', label: 'Owned by me' },
                { id: 'shared', label: 'Shared with me' },
              ].map((item) => (
                <button
                  key={item.id}
                  className={`filter-chip ${filter === item.id ? 'selected' : ''}`}
                  aria-pressed={filter === item.id}
                  onClick={() => void navigate(item.id === 'all' ? '/' : `/?filter=${item.id}`)}
                >
                  {item.id === 'shared' && <Users size={14} />}
                  {item.label}
                </button>
              ))}
            </div>
            <label className="sort-select">
              <span>Sort by:</span>
              <select
                aria-label="Sort documents"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="updated">Last edited</option>
                <option value="created">Date created</option>
                <option value="title">Name</option>
              </select>
              <ChevronDown size={13} />
            </label>
          </div>
          {loading ? (
            <div className="document-grid" aria-label="Loading documents">
              {[0, 1, 2].map((index) => (
                <div className="skeleton-card" key={index}>
                  <div />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="empty-state" role="alert">
              <FolderOpen size={31} />
              <h3>We couldn’t open your workspace.</h3>
              <p>{error}</p>
              <button className="button button-secondary" onClick={() => void refresh()}>
                Try again
              </button>
            </div>
          ) : !filtered.length ? (
            <div className="empty-state">
              <span className="empty-icon">
                {query ? (
                  <Search size={29} />
                ) : filter === 'shared' ? (
                  <Users size={29} />
                ) : (
                  <FilePlus2 size={29} />
                )}
              </span>
              <h3>
                {query
                  ? 'No documents found.'
                  : filter === 'shared'
                    ? 'Good work is on its way.'
                    : 'Your next idea belongs here.'}
              </h3>
              <p>
                {query
                  ? 'Try another title or a word from your document.'
                  : filter === 'shared'
                    ? 'Switch to another teammate and share a document with this account.'
                    : 'Start with a blank page or bring a file you’ve already started.'}
              </p>
              {query ? (
                <button className="button button-secondary" onClick={() => setQuery('')}>
                  Clear search
                </button>
              ) : (
                filter !== 'shared' && (
                  <button className="button button-primary" onClick={() => void create()}>
                    <Plus size={16} />
                    Create a document
                  </button>
                )
              )}
            </div>
          ) : view === 'grid' ? (
            <div className="document-grid">
              {filtered.map((document, index) => (
                <DocumentCard
                  key={document.id}
                  document={document}
                  index={index}
                  onOpen={() => void navigate(`/documents/${document.id}`)}
                />
              ))}
            </div>
          ) : (
            <div className="document-list">
              <div className="list-labels">
                <span>DOCUMENT NAME</span>
                <span>OWNER</span>
                <span>ACCESS</span>
                <span>LAST EDITED</span>
              </div>
              {filtered.map((document) => (
                <button
                  className="document-row"
                  key={document.id}
                  onClick={() => void navigate(`/documents/${document.id}`)}
                >
                  <span>
                    <span className="row-file-icon">
                      <FileText size={21} />
                    </span>
                    <strong>{document.title}</strong>
                  </span>
                  <span>
                    <Avatar user={USERS.find((person) => person.id === document.ownerId)!} small />
                    {document.ownerId === user.id
                      ? 'You'
                      : USERS.find((person) => person.id === document.ownerId)!.name.split(' ')[0]}
                  </span>
                  <span className="row-role">
                    {document.role === 'owner'
                      ? 'Owner'
                      : document.role === 'editor'
                        ? 'Can edit'
                        : 'View only'}
                  </span>
                  <span>{relativeTime(document.updatedAt)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
        <footer className="dashboard-footer">
          <span className="footer-brand">folio.</span>
          <span>Good things happen on the same page.</span>
          <span>Import .txt & .md · Up to 256 KB</span>
        </footer>
      </main>
    </>
  );
}
