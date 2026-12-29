'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../lib/api';
import { sessionStore } from '../../lib/session-storage';
import type { Document, RichNode, UserId } from '../../shared/types';

export type SaveState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict';
interface Draft {
  title: string;
  content: RichNode;
  revision: number;
}

export function useDocument(
  id: string,
  userId: UserId,
  ready: boolean,
  onSaved: (document: Document) => void,
) {
  const [document, setDocument] = useState<Document | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [recovered, setRecovered] = useState(false);
  const current = useRef<Document | null>(null);
  const dirty = useRef(false);
  const editVersion = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const blocked = useRef(false);
  const alive = useRef(true);
  const loadGeneration = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const draftKey = `folio_draft:${userId}:${id}`;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  const persistDraft = useCallback(() => {
    if (!current.current) return;
    try {
      sessionStore.set(
        draftKey,
        JSON.stringify({
          title: current.current.title,
          content: current.current.content,
          revision: current.current.revision,
        }),
      );
    } catch {
      /* Saving to the server still works when browser storage is full. */
    }
  }, [draftKey]);

  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (blocked.current) return false;
    if (inFlight.current) return inFlight.current;
    if (!dirty.current || !current.current || current.current.role === 'viewer') return true;
    const operation = (async () => {
      while (dirty.current && current.current && alive.current) {
        const snapshot = current.current;
        const version = editVersion.current;
        if (alive.current) {
          setSaveState('saving');
          setSaveError(null);
        }
        try {
          const result = await api<{ document: Document }>(`/documents/${id}`, userId, {
            method: 'PUT',
            body: JSON.stringify({
              title: snapshot.title,
              content: snapshot.content,
              revision: snapshot.revision,
            }),
          });
          if (!alive.current) return true;
          if (version === editVersion.current) {
            current.current = result.document;
            dirty.current = false;
            setDocument(result.document);
            setSaveState('saved');
            sessionStore.remove(draftKey);
          } else {
            current.current = {
              ...current.current!,
              revision: result.document.revision,
              updatedAt: result.document.updatedAt,
            };
            setDocument(current.current);
            setSaveState('pending');
            persistDraft();
          }
          onSavedRef.current(result.document);
        } catch (failure) {
          if (!alive.current) return false;
          const isConflict = failure instanceof ApiError && failure.status === 409;
          blocked.current =
            isConflict || (failure instanceof ApiError && [403, 404].includes(failure.status));
          setSaveState(isConflict ? 'conflict' : 'error');
          setSaveError(
            failure instanceof Error
              ? failure.message
              : 'Your changes have not saved. Please try again.',
          );
          persistDraft();
          return false;
        }
      }
      return true;
    })();
    inFlight.current = operation;
    const success = await operation;
    inFlight.current = null;
    // A flush requested during typing must save every edit, including edits made in flight.
    return success;
  }, [id, userId, draftKey, persistDraft]);

  const load = useCallback(
    async (discardDraft = false) => {
      const generation = ++loadGeneration.current;
      try {
        setLoadError(null);
        const result = await api<{ document: Document }>(`/documents/${id}`, userId);
        if (!alive.current || generation !== loadGeneration.current) return;
        let restored = result.document;
        blocked.current = false;
        dirty.current = false;
        setSaveState('saved');
        setSaveError(null);
        if (discardDraft) sessionStore.remove(draftKey);
        else {
          const savedDraft = sessionStore.get(draftKey);
          if (savedDraft) {
            try {
              const draft = JSON.parse(savedDraft) as Draft;
              if (restored.role !== 'viewer' && draft.content && typeof draft.title === 'string') {
                restored = { ...restored, title: draft.title, content: draft.content };
                dirty.current = true;
                setRecovered(true);
                if (draft.revision !== result.document.revision) {
                  blocked.current = true;
                  setSaveState('conflict');
                  setSaveError(
                    'Your recovered draft and the server version both changed. Download your draft before loading the latest version.',
                  );
                } else setSaveState('pending');
              }
            } catch {
              sessionStore.remove(draftKey);
            }
          }
        }
        current.current = restored;
        setDocument(restored);
        if (dirty.current && !blocked.current) timer.current = setTimeout(() => void save(), 800);
      } catch (failure) {
        if (alive.current)
          setLoadError(
            failure instanceof Error ? failure.message : 'Could not open this document.',
          );
      }
    },
    [id, userId, draftKey, save],
  );

  useEffect(() => {
    alive.current = true;
    if (ready) void load();
    return () => {
      alive.current = false;
      loadGeneration.current++;
      clearTimeout(timer.current);
    };
  }, [ready, load]);

  const edit = useCallback(
    (changes: { title?: string; content?: RichNode }) => {
      if (!current.current || current.current.role === 'viewer') return;
      current.current = { ...current.current, ...changes };
      editVersion.current++;
      dirty.current = true;
      setDocument(current.current);
      persistDraft();
      if (!blocked.current) {
        setSaveState('pending');
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void save(), 800);
      }
    },
    [persistDraft, save],
  );

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current) {
        persistDraft();
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const onOnline = () => {
      if (dirty.current && !blocked.current) void save();
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('online', onOnline);
    };
  }, [save, persistDraft]);

  return {
    document,
    loadError,
    saveState,
    saveError,
    recovered,
    edit,
    save,
    reload: () => load(true),
    retryLoad: () => load(),
    isDirty: () => dirty.current,
  };
}
