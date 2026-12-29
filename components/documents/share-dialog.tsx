'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  LoaderCircle,
  LockKeyhole,
  Pencil,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Dialog } from '../ui/dialog';
import { Avatar } from '../ui/avatar';
import { useWorkspace } from '../workspace/workspace-provider';
import { api } from '../../lib/api';
import { USERS, type Access, type Document, type UserId } from '../../shared/types';

export function ShareDialog({ document, onClose }: { document: Document; onClose: () => void }) {
  const { user, notify, refresh } = useWorkspace();
  const [access, setAccess] = useState<Access | null>(null);
  const [target, setTarget] = useState<UserId | ''>('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const isOwner = document.role === 'owner';
  useEffect(() => {
    let active = true;
    api<Access>(`/documents/${document.id}/access`, user.id)
      .then((result) => {
        if (active) setAccess(result);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [document.id, user.id]);
  const available = USERS.filter(
    (person) =>
      person.id !== access?.ownerId && !access?.shares.some((share) => share.userId === person.id),
  );

  async function update(userId: UserId, nextRole?: 'editor' | 'viewer') {
    setBusy(true);
    setError(null);
    try {
      const result = await api<Access>(
        `/documents/${document.id}/access${nextRole ? '' : `/${userId}`}`,
        user.id,
        {
          method: nextRole ? 'PUT' : 'DELETE',
          ...(nextRole ? { body: JSON.stringify({ userId, role: nextRole }) } : {}),
        },
      );
      setAccess(result);
      setTarget('');
      await refresh();
      notify(
        nextRole
          ? `Access updated for ${USERS.find((person) => person.id === userId)!.name.split(' ')[0]}.`
          : 'Access removed.',
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update sharing.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Good work is better together."
      description={`Share “${document.title}” with your teammates.`}
      onClose={onClose}
      wide
    >
      {isOwner && available.length > 0 && (
        <form
          className="share-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (target) void update(target, role);
          }}
        >
          <label className="share-person-select">
            <UserPlus size={17} />
            <select
              aria-label="Teammate to share with"
              value={target}
              onChange={(event) => setTarget(event.target.value as UserId)}
              required
              disabled={busy || !access}
            >
              <option value="" disabled>
                Choose a teammate
              </option>
              {available.map((person) => (
                <option value={person.id} key={person.id}>
                  {person.name} · {person.email}
                </option>
              ))}
            </select>
            <ChevronDown size={13} />
          </label>
          <label className="share-role-select">
            <select
              aria-label="Permission for teammate"
              value={role}
              onChange={(event) => setRole(event.target.value as 'editor' | 'viewer')}
              disabled={busy}
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
            <ChevronDown size={12} />
          </label>
          <button className="button button-primary" disabled={!target || busy} type="submit">
            {busy ? <LoaderCircle className="spin" size={16} /> : 'Share'}
          </button>
        </form>
      )}
      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}
      <div className="share-section-title">People with access</div>
      {!access ? (
        !error && (
          <div className="share-loading">
            <LoaderCircle className="spin" size={18} />
            Loading access…
          </div>
        )
      ) : (
        <div className="share-people">
          {[
            USERS.find((person) => person.id === access.ownerId)!,
            ...USERS.filter((person) => access.shares.some((share) => share.userId === person.id)),
          ].map((person) => {
            const personRole =
              person.id === access.ownerId
                ? 'owner'
                : access.shares.find((share) => share.userId === person.id)!.role;
            return (
              <div className="share-person" key={person.id}>
                <Avatar user={person} />
                <span>
                  <strong>
                    {person.name}
                    {person.id === user.id && <small> (you)</small>}
                  </strong>
                  <small>{person.email}</small>
                </span>
                {personRole === 'owner' ? (
                  <span className="owner-label">
                    <ShieldCheck size={14} />
                    Owner
                  </span>
                ) : isOwner ? (
                  <label className="member-role-select">
                    <select
                      aria-label={`Access for ${person.name}`}
                      value={personRole}
                      disabled={busy}
                      onChange={(event) =>
                        void update(
                          person.id,
                          event.target.value === 'remove'
                            ? undefined
                            : (event.target.value as 'editor' | 'viewer'),
                        )
                      }
                    >
                      <option value="editor">Can edit</option>
                      <option value="viewer">Can view</option>
                      <option value="remove">Remove access</option>
                    </select>
                    <ChevronDown size={12} />
                  </label>
                ) : (
                  <span className="member-label">
                    {personRole === 'editor' ? <Pencil size={13} /> : <Eye size={13} />}
                    {personRole === 'editor' ? 'Can edit' : 'Can view'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="share-access-note">
        <span className="access-lock">
          <LockKeyhole size={18} />
        </span>
        <div>
          <strong>Only invited teammates</strong>
          <p>
            Having the link doesn’t grant access.{' '}
            {isOwner ? 'You control who can view or edit.' : 'The owner manages sharing.'}
          </p>
        </div>
      </div>
      <div className="share-dialog-footer">
        <button
          className="button button-secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            } catch {
              setError('Your browser could not copy the link. Copy it from the address bar.');
            }
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        <button className="button button-primary" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="share-demo-hint">
        <Users size={13} />
        Demo links open within this browser’s workspace. Switch accounts to test access.
      </p>
    </Dialog>
  );
}
