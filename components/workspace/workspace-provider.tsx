'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { Check, CircleAlert, X } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { sessionStore } from '../../lib/session-storage';
import { USERS, type DocumentSummary, type User, type UserId } from '../../shared/types';

interface WorkspaceState {
  user: User;
  documents: DocumentSummary[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  switchUser: (id: UserId) => Promise<void>;
  navigate: (href: string) => Promise<void>;
  notify: (message: string, kind?: 'success' | 'error') => void;
  updateDocument: (document: DocumentSummary) => void;
  beforeNavigate: React.MutableRefObject<(() => Promise<boolean>) | null>;
}
const WorkspaceContext = createContext<WorkspaceState | null>(null);
let bootstrap: Promise<void> | undefined;

async function ensureWorkspace() {
  if (!bootstrap)
    bootstrap = api('/session', 'maya')
      .then(() => {})
      .catch(async (error) => {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        await api('/workspaces', 'maya', { method: 'POST' });
      })
      .catch((error) => {
        bootstrap = undefined;
        throw error;
      });
  return bootstrap;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<UserId>('maya');
  const [hydrated, setHydrated] = useState(false);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);
  const beforeNavigate = useRef<(() => Promise<boolean>) | null>(null);
  const router = useRouter();
  const generation = useRef(0);

  const notify = useCallback(
    (message: string, kind: 'success' | 'error' = 'success') => setToast({ message, kind }),
    [],
  );
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const loadDocuments = useCallback(async (id: UserId) => {
    const requestGeneration = ++generation.current;
    const result = await api<{ documents: DocumentSummary[] }>('/documents', id);
    if (generation.current === requestGeneration) setDocuments(result.documents);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      await ensureWorkspace();
      await loadDocuments(userId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load your workspace.');
    } finally {
      setLoading(false);
    }
  }, [userId, loadDocuments]);

  useEffect(() => {
    const saved = sessionStore.get('folio_user');
    const id = USERS.some((user) => user.id === saved) ? (saved as UserId) : 'maya';
    setUserId(id);
    setHydrated(true);
    ensureWorkspace()
      .then(() => loadDocuments(id))
      .catch((failure) => setError(failure.message))
      .finally(() => setLoading(false));
  }, [loadDocuments]);

  const navigate = useCallback(
    async (href: string) => {
      if (beforeNavigate.current && !(await beforeNavigate.current())) return;
      router.push(href);
    },
    [router],
  );

  const switchUser = useCallback(
    async (id: UserId) => {
      if (id === userId) return;
      if (beforeNavigate.current && !(await beforeNavigate.current())) return;
      setLoading(true);
      try {
        await loadDocuments(id);
        setUserId(id);
        sessionStore.set('folio_user', id);
        router.push('/');
        notify(
          `You're now viewing as ${USERS.find((user) => user.id === id)!.name.split(' ')[0]}.`,
        );
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : 'Could not switch accounts.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [userId, loadDocuments, router, notify],
  );

  const updateDocument = useCallback(
    (document: DocumentSummary) =>
      setDocuments((current) =>
        [document, ...current.filter((item) => item.id !== document.id)].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        ),
      ),
    [],
  );

  return (
    <WorkspaceContext.Provider
      value={{
        user: USERS.find((user) => user.id === userId)!,
        documents,
        loading,
        error,
        refresh,
        switchUser,
        navigate,
        notify,
        updateDocument,
        beforeNavigate,
      }}
    >
      {hydrated ? children : <div className="page-loading">Opening your workspace…</div>}
      {toast && (
        <div
          className={`toast toast-${toast.kind}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
        >
          {toast.kind === 'success' ? <Check size={18} /> : <CircleAlert size={18} />}
          <span>{toast.message}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return context;
}
