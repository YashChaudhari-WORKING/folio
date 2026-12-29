'use client';

import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Blocks,
  ChevronDown,
  ChevronRight,
  FileText,
  Files,
  FolderOpen,
  HelpCircle,
  Menu,
  PanelLeftClose,
  Plus,
  Users,
} from 'lucide-react';
import { useWorkspace } from './workspace-provider';
import { Avatar } from '../ui/avatar';
import { Dialog } from '../ui/dialog';
import { USERS } from '../../shared/types';

export function Sidebar() {
  const { user, documents, navigate, switchUser } = useWorkspace();
  const pathname = usePathname();
  const query = useSearchParams();
  const [accounts, setAccounts] = useState(false);
  const [help, setHelp] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [switching, setSwitching] = useState(false);
  const filter = query.get('filter') ?? 'all';
  const go = (href: string) => {
    setMobile(false);
    void navigate(href);
  };
  return (
    <>
      <button
        className="mobile-menu icon-button"
        aria-label="Open navigation"
        onClick={() => setMobile(true)}
      >
        <Menu size={22} />
      </button>
      {mobile && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`sidebar ${mobile ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <button className="brand" onClick={() => go('/')} aria-label="Folio home">
            <span className="brand-mark">
              f<span />
            </span>
            folio<span className="brand-period">.</span>
          </button>
          <button
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <PanelLeftClose size={19} />
          </button>
        </div>
        <div className="workspace-label">
          <span className="workspace-icon">
            <Blocks size={17} />
          </span>
          <span>
            Ajaia workspace<small>A little space for big ideas</small>
          </span>
          <ChevronDown size={14} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="main-nav" aria-label="Workspace">
          {[
            { id: 'all', label: 'All documents', icon: Files, count: documents.length },
            {
              id: 'owned',
              label: 'Owned by me',
              icon: FolderOpen,
              count: documents.filter((doc) => doc.role === 'owner').length,
            },
            {
              id: 'shared',
              label: 'Shared with me',
              icon: Users,
              count: documents.filter((doc) => doc.role !== 'owner').length,
            },
          ].map((item) => (
            <button
              key={item.id}
              className={`nav-item ${pathname === '/' && filter === item.id ? 'active' : ''}`}
              onClick={() => go(item.id === 'all' ? '/' : `/?filter=${item.id}`)}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              <span className="nav-count">{item.count}</span>
            </button>
          ))}
        </nav>
        <div className="nav-caption recent-caption">PICK UP WHERE YOU LEFT OFF</div>
        <nav className="recent-nav" aria-label="Recent documents">
          {documents.slice(0, 4).map((doc) => (
            <button
              key={doc.id}
              className={`recent-nav-item ${pathname === `/documents/${doc.id}` ? 'selected' : ''}`}
              onClick={() => go(`/documents/${doc.id}`)}
            >
              <FileText size={16} />
              <span>{doc.title}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-note">
            <span className="demo-label">
              <span />
              YOUR DEMO SPACE
            </span>
            <p>Good ideas are better together.</p>
            <button onClick={() => setAccounts(true)}>
              Try another teammate <ChevronRight size={14} />
            </button>
          </div>
          <button className="help-button" onClick={() => setHelp(true)}>
            <HelpCircle size={17} /> A quick look around <ChevronRight size={14} />
          </button>
          <button
            className="account-button"
            onClick={() => setAccounts(true)}
            aria-label={`Switch demo account, currently ${user.name}`}
          >
            <Avatar user={user} />
            <span>
              {user.name}
              <small>{user.title}</small>
            </span>
            <ChevronDown size={15} />
          </button>
        </div>
      </aside>
      {accounts && (
        <Dialog
          title="A different point of view"
          description="Switch demo accounts to explore sharing. Each teammate sees only documents they own or can access."
          onClose={() => setAccounts(false)}
        >
          <div className="account-options">
            {USERS.map((person) => (
              <button
                key={person.id}
                className={`account-option ${user.id === person.id ? 'is-current' : ''}`}
                disabled={switching}
                onClick={async () => {
                  setSwitching(true);
                  await switchUser(person.id);
                  setSwitching(false);
                  setAccounts(false);
                }}
              >
                <Avatar user={person} />
                <span>
                  <strong>{person.name}</strong>
                  <small>{person.email}</small>
                </span>
                <span className="account-option-state">
                  {user.id === person.id ? 'Current' : 'Switch'}
                </span>
              </button>
            ))}
          </div>
          <div className="dialog-note">
            These are simulated accounts for the assessment. No passwords or emails are needed. Your
            workspace is separate from other reviewers’ workspaces.
          </div>
        </Dialog>
      )}
      {help && (
        <Dialog
          title="Your ideas, at home."
          description="A few things to help you get started with Folio."
          onClose={() => setHelp(false)}
        >
          <div className="help-steps">
            <div>
              <span>
                <Plus size={19} />
              </span>
              <section>
                <h3>Start something</h3>
                <p>Create a blank document or import a UTF-8 .txt or .md file, up to 256 KB.</p>
              </section>
            </div>
            <div>
              <span>
                <FileText size={19} />
              </span>
              <section>
                <h3>Make it yours</h3>
                <p>
                  Use the formatting toolbar or keyboard shortcuts. Changes save automatically as
                  you write.
                </p>
              </section>
            </div>
            <div>
              <span>
                <Users size={19} />
              </span>
              <section>
                <h3>Bring someone in</h3>
                <p>
                  Share with a teammate as an editor or viewer, then switch accounts to see their
                  experience.
                </p>
              </section>
            </div>
          </div>
          <button className="button button-primary full-width" onClick={() => setHelp(false)}>
            Make some room for an idea
          </button>
        </Dialog>
      )}
    </>
  );
}
