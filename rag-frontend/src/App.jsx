import { useEffect, useMemo, useRef, useState } from 'react';
import {
  agentChat,
  getApiBaseUrl,
  getIndexInfo,
  healthCheck,
  processFile,
  pushIndex,
  resumeAgent,
  setApiBaseUrl,
  setAuthToken,
  uploadFile,
} from './api.js';
import AuthPage from './AuthPage.jsx';

const DEFAULT_THREAD_ID = `thread_${Date.now()}`;

function normalizeProjectId(value) {
  return value.trim().replace(/[^a-zA-Z0-9]/g, '') || 'demoproject';
}

function makeId(prefix = 'id') {
  return crypto.randomUUID?.() || `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function getReadableError(error) {
  const original = error?.message || 'Something went wrong.';
  const lower = original.toLowerCase();

  if (lower.includes('connection unavailable') || lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Connection unavailable. Please check the workspace settings and try again.';
  }

  if (
    error?.status === 401 ||
    error?.status === 403 ||
    lower.includes('api key') ||
    lower.includes('unauthorized') ||
    lower.includes('incorrect api key') ||
    lower.includes('unicodeencodeerror') ||
    lower.includes('ascii') ||
    lower.includes('embeddings') ||
    lower.includes('openai')
  ) {
    return 'The assistant could not complete this request because the AI provider is not configured correctly.';
  }

  if (lower.includes('gmail service not configured')) {
    return 'Mail access is not connected yet.';
  }

  if (lower.includes('calendar service not configured')) {
    return 'Calendar access is not connected yet.';
  }

  if (error?.status >= 500) {
    return 'The workspace could not complete this request. Please try again after checking the backend.';
  }

  return original.length > 160 ? 'The request could not be completed. Please try again.' : original;
}

function responseText(data) {
  if (!data) return '';
  return (
    data.response ||
    data.answer ||
    data.final_answer ||
    data.result ||
    data.message ||
    data.output ||
    data.content ||
    data.signal ||
    JSON.stringify(data, null, 2)
  );
}

function getPendingAction(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.status === 'pending_approval') {
    return data.action_details || data.pending_action || data.proposed_action || data.action || { type: data.type || 'action' };
  }
  return data.pending_action || data.proposed_action || data.action_request || null;
}

function formatAction(action) {
  if (!action) return '';
  if (typeof action === 'string') return action;

  const entries = Object.entries(action).filter(([, value]) => {
    if (value === null || value === undefined) return false;
    if (Array.isArray(value)) return value.length > 0;
    return String(value).trim() !== '';
  });

  if (!entries.length) return action.type || 'Action request';
  return entries
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${Array.isArray(value) ? value.join(', ') : value}`)
    .join('\n');
}

function StatusPill({ serverStatus }) {
  const labels = { checking: 'Checking', online: 'Connected', offline: 'Offline' };
  return <span className={`server-pill ${serverStatus}`}>{labels[serverStatus] || 'Unknown'}</span>;
}

function Message({ message, onApprove, onCancel, approvalLoading }) {
  const isUser = message.role === 'user';

  return (
    <article className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      {!isUser && <div className="avatar assistant-avatar">✦</div>}
      <div className="message-card">
        <p>{message.text}</p>
        {message.pendingAction && (
          <div className="approval-card">
            <span>Approval required</span>
            <pre>{formatAction(message.pendingAction)}</pre>
            <div className="approval-actions">
              <button type="button" onClick={onApprove} disabled={approvalLoading}>Approve</button>
              <button type="button" onClick={onCancel} disabled={approvalLoading}>Cancel</button>
            </div>
          </div>
        )}
      </div>
      {isUser && <div className="avatar user-avatar">You</div>}
    </article>
  );
}

function TypingIndicator() {
  return (
    <article className="message-row assistant typing-row">
      <div className="avatar assistant-avatar">✦</div>
      <div className="typing-card"><i /><i /><i /></div>
    </article>
  );
}

function DocumentState({ stage }) {
  const items = [
    { key: 'upload', title: 'Upload' },
    { key: 'process', title: 'Process' },
    { key: 'searchable', title: 'Searchable' },
  ];
  const order = { idle: -1, upload: 0, process: 1, ready: 1, indexing: 2, indexed: 2 };
  const activeIndex = order[stage] ?? -1;

  return (
    <div className="doc-steps">
      {items.map((item, index) => (
        <div className={`doc-step ${index <= activeIndex ? 'done' : ''}`} key={item.key}>
          <span>{index <= activeIndex ? '✓' : index + 1}</span>
          <small>{item.title}</small>
        </div>
      ))}
    </div>
  );
}

function DocumentsPanel({
  open,
  onClose,
  selectedFile,
  chunkSize,
  setChunkSize,
  overlapSize,
  setOverlapSize,
  handleFileSelected,
  handlePrepare,
  handleIndexInfo,
  docLoading,
  docStatus,
  indexInfo,
  documentStage,
}) {
  if (!open) return null;
  const readyForSearch = documentStage === 'indexed';
  const canPrepare = documentStage === 'ready' || documentStage === 'indexed';

  return (
    <div className="overlay" onMouseDown={onClose}>
      <section className="documents-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="panel-top">
          <div>
            <span className="eyebrow">Files</span>
            <h2>Add documents to your workspace</h2>
            <p>Choose a PDF or TXT file. The workspace will add and process it automatically.</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close">×</button>
        </div>

        {docStatus && <div className={`inline-status ${docStatus.type}`}>{docStatus.message}</div>}

        <div className="files-layout">
          <div className={`drop-card ${docLoading ? 'busy' : ''}`}>
            <input
              id="fileInput"
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) handleFileSelected(file);
                event.target.value = '';
              }}
            />
            <label htmlFor="fileInput">
              <span className="upload-mark">＋</span>
              <strong>{selectedFile ? selectedFile.name : 'Choose a document'}</strong>
              <small>PDF or TXT</small>
            </label>
          </div>

          <div className="file-summary-card">
            <h3>Document status</h3>
            <DocumentState stage={documentStage} />
            <div className="summary-list">
              <div><span>Current file</span><strong>{selectedFile?.name || 'No document yet'}</strong></div>
              <div><span>Import</span><strong>{docLoading ? 'Working…' : documentStage === 'ready' || readyForSearch ? 'Ready' : 'Waiting'}</strong></div>
              <div><span>Search</span><strong>{readyForSearch ? 'Enabled' : canPrepare ? 'Not enabled yet' : 'Waiting'}</strong></div>
            </div>
          </div>
        </div>

        <details className="advanced-box">
          <summary>Advanced options</summary>
          <div className="advanced-grid">
            <label>
              Chunk size
              <input type="number" min="100" value={chunkSize} onChange={(event) => setChunkSize(event.target.value)} />
            </label>
            <label>
              Overlap
              <input type="number" min="0" value={overlapSize} onChange={(event) => setOverlapSize(event.target.value)} />
            </label>
          </div>
        </details>

        <div className="panel-actions">
          <button className="primary-action" type="button" onClick={handlePrepare} disabled={!canPrepare || docLoading === 'prepare'}>
            {docLoading === 'prepare' ? 'Enabling…' : readyForSearch ? 'Search enabled' : 'Enable document search'}
          </button>
          <button className="secondary-action" type="button" onClick={handleIndexInfo} disabled={docLoading === 'status'}>Refresh status</button>
        </div>

        {indexInfo && (
          <details className="response-details">
            <summary>Response details</summary>
            <pre>{JSON.stringify(indexInfo, null, 2)}</pre>
          </details>
        )}
      </section>
    </div>
  );
}

function ActivityPanel({ open, onClose, events }) {
  if (!open) return null;

  return (
    <div className="activity-popover">
      <div className="activity-head">
        <strong>Recent activity</strong>
        <button type="button" onClick={onClose}>×</button>
      </div>
      {events.length ? (
        <div className="activity-list">
          {events.map((event) => (
            <div className={`activity-item ${event.type}`} key={event.id}>
              <span />
              <div><strong>{event.title}</strong><small>{event.time}</small></div>
            </div>
          ))}
        </div>
      ) : <p className="muted">No activity yet.</p>}
    </div>
  );
}

function SettingsPanel({ open, onClose, apiUrl, setApiUrl, projectId, setProjectId, serverStatus }) {
  if (!open) return null;

  return (
    <div className="overlay" onMouseDown={onClose}>
      <section className="settings-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="panel-top">
          <div>
            <span className="eyebrow">Settings</span>
            <h2>Workspace settings</h2>
            <p>Change the active project or backend connection.</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose}>×</button>
        </div>
        <div className={`settings-status ${serverStatus}`}>
          <span />
          {serverStatus === 'online' ? 'Connected successfully' : serverStatus === 'checking' ? 'Checking connection…' : 'Connection unavailable'}
        </div>
        <label className="clean-field">
          Backend URL
          <input value={apiUrl} onChange={(event) => setApiUrl(event.target.value)} onBlur={() => setApiBaseUrl(apiUrl)} />
        </label>
        <label className="clean-field">
          Project ID
          <input value={projectId} onChange={(event) => setProjectId(event.target.value)} />
        </label>
        <button className="primary-action wide" type="button" onClick={onClose}>Done</button>
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   Workspace — Extracted as its own component so that
   hooks are never called conditionally in the parent.
   ═══════════════════════════════════════════════════════ */
function Workspace({ onLogout }) {
  const [projectId, setProjectId] = useState('demoproject');
  const safeProjectId = useMemo(() => normalizeProjectId(projectId), [projectId]);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [serverStatus, setServerStatus] = useState('checking');

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [isThinking, setIsThinking] = useState(false);
  const [threadId, setThreadId] = useState(DEFAULT_THREAD_ID);
  const [approvalLoading, setApprovalLoading] = useState(false);

  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);

  const [selectedFile, setSelectedFile] = useState(null);
  const [lastFileId, setLastFileId] = useState('');
  const [chunkSize, setChunkSize] = useState(300);
  const [overlapSize, setOverlapSize] = useState(50);
  const [indexInfo, setIndexInfo] = useState(null);
  const [docLoading, setDocLoading] = useState('');
  const [docStatus, setDocStatus] = useState(null);
  const [documentStage, setDocumentStage] = useState('idle');
  const [events, setEvents] = useState([]);

  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    async function check() {
      try {
        await healthCheck();
        if (mounted) setServerStatus('online');
      } catch {
        if (mounted) setServerStatus('offline');
      }
    }
    check();
    const timer = setInterval(check, 12000);
    return () => { mounted = false; clearInterval(timer); };
  }, [apiUrl]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '24px';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  function addEvent(type, title) {
    setEvents((items) => [
      { id: makeId('event'), type, title, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
      ...items,
    ].slice(0, 8));
  }

  async function handleFileSelected(file) {
    setSelectedFile(file);
    setIndexInfo(null);
    setDocStatus({ type: 'loading', message: 'Adding document…' });
    setDocLoading('upload');
    setDocumentStage('upload');

    try {
      const uploadData = await uploadFile(safeProjectId, file);
      const fileId = uploadData?.file_id || '';
      setLastFileId(fileId);
      setDocStatus({ type: 'loading', message: 'Preparing document…' });
      setDocLoading('process');
      setDocumentStage('process');

      const processData = await processFile(safeProjectId, {
        file_id: fileId || null,
        chunk_size: Number(chunkSize),
        overlap_size: Number(overlapSize),
        do_reset: true,
      });
      setIndexInfo(processData);
      setDocumentStage('ready');
      setDocStatus({ type: 'success', message: 'Document added successfully.' });
      addEvent('success', 'Document added successfully.');
    } catch (error) {
      const message = getReadableError(error);
      setDocStatus({ type: 'error', message });
      setDocumentStage(lastFileId ? 'ready' : 'idle');
      addEvent('error', message);
    } finally {
      setDocLoading('');
    }
  }

  async function handlePrepare() {
    if (!lastFileId) {
      setDocStatus({ type: 'error', message: 'Add a document first.' });
      return;
    }
    try {
      setDocLoading('prepare');
      setDocumentStage('indexing');
      setDocStatus({ type: 'loading', message: 'Enabling document search…' });
      const data = await pushIndex(safeProjectId, true);
      setIndexInfo(data);
      setDocumentStage('indexed');
      setDocStatus({ type: 'success', message: 'Document search is enabled.' });
      addEvent('success', 'Document search is enabled.');
    } catch (error) {
      const message = getReadableError(error);
      setDocumentStage('ready');
      setDocStatus({ type: 'error', message });
      addEvent('error', message);
    } finally {
      setDocLoading('');
    }
  }

  async function handleIndexInfo() {
    try {
      setDocLoading('status');
      const data = await getIndexInfo(safeProjectId);
      setIndexInfo(data);
      setDocStatus({ type: 'success', message: 'Status refreshed.' });
      addEvent('success', 'Status refreshed.');
    } catch (error) {
      const message = getReadableError(error);
      setDocStatus({ type: 'error', message });
      addEvent('error', message);
    } finally {
      setDocLoading('');
    }
  }

  function addUserMessage(text) {
    setMessages((items) => [...items, { id: makeId('user'), role: 'user', text }]);
  }

  function addAssistantMessage(text, data = null) {
    const pendingAction = getPendingAction(data);
    setMessages((items) => [...items, { id: makeId('assistant'), role: 'assistant', text: text || 'Done.', raw: data, pendingAction }]);
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || isThinking) return;
    setInput('');
    addUserMessage(text);
    setIsThinking(true);

    try {
      const data = await agentChat({ query: text, projectId: safeProjectId, threadId });
      if (data?.thread_id) setThreadId(data.thread_id);
      addAssistantMessage(responseText(data), data);
      addEvent('success', 'Assistant replied.');
    } catch (error) {
      const message = getReadableError(error);
      addAssistantMessage(message);
      addEvent('error', message);
    } finally {
      setIsThinking(false);
    }
  }

  async function handleApproval(approve) {
    try {
      setApprovalLoading(true);
      const data = await resumeAgent(threadId, approve);
      addAssistantMessage(responseText(data) || (approve ? 'Action approved.' : 'Action cancelled.'), data);
      addEvent('success', approve ? 'Action approved.' : 'Action cancelled.');
    } catch (error) {
      const message = getReadableError(error);
      addAssistantMessage(message);
      addEvent('error', message);
    } finally {
      setApprovalLoading(false);
    }
  }

  function startNewChat() {
    setMessages([]);
    setThreadId(`thread_${Date.now()}`);
    setInput('');
    addEvent('success', 'New conversation started.');
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="workspace">
      <div className="ambient one" />
      <div className="ambient two" />

      <header className="top-nav unified">
        <button className="brand-button" type="button" onClick={startNewChat} aria-label="New chat">
          <span className="brand-logo">✦</span>
          <strong>AI Workspace</strong>
        </button>

        <div className="nav-title">
          <span>Workspace Assistant</span>
          <small>One assistant for documents, email, calendar, and actions</small>
        </div>

        <div className="nav-actions">
          <StatusPill serverStatus={serverStatus} />
          <button className="nav-button" type="button" onClick={() => setDocumentsOpen(true)}>Files</button>
          <button className="nav-icon" type="button" onClick={() => setActivityOpen((value) => !value)} aria-label="Activity">◌</button>
          <button className="nav-icon" type="button" onClick={() => setSettingsOpen(true)} aria-label="Settings">⚙</button>
          <button className="nav-button logout-btn" type="button" onClick={onLogout}>Logout</button>
        </div>
        <ActivityPanel open={activityOpen} onClose={() => setActivityOpen(false)} events={events} />
      </header>

      <main className="chat-shell">
        {messages.length === 0 ? (
          <section className="empty-chat">
            <div className="sparkle-mark">✦</div>
            <h1>What can I help you with?</h1>
            
          </section>
        ) : (
          <section className="conversation" aria-live="polite">
            {messages.map((message) => (
              <Message key={message.id} message={message} onApprove={() => handleApproval(true)} onCancel={() => handleApproval(false)} approvalLoading={approvalLoading} />
            ))}
            {isThinking && <TypingIndicator />}
            <div ref={chatEndRef} />
          </section>
        )}
      </main>

      <footer className="composer-wrap">
        <div className="composer">
          <button className="plus-button" type="button" onClick={() => setDocumentsOpen(true)} aria-label="Open files">＋</button>
          <textarea
            ref={textareaRef}
            value={input}
            rows={1}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything…"
          />
          <button className="send-button" type="button" onClick={handleSend} disabled={!input.trim() || isThinking} aria-label="Send">
            {isThinking ? <span className="mini-spinner" /> : '↑'}
          </button>
        </div>
        <small>{lastFileId ? 'Document added' : 'Add files with +'} · Project: <b>{safeProjectId}</b></small>
      </footer>

      <DocumentsPanel
        open={documentsOpen}
        onClose={() => setDocumentsOpen(false)}
        selectedFile={selectedFile}
        chunkSize={chunkSize}
        setChunkSize={setChunkSize}
        overlapSize={overlapSize}
        setOverlapSize={setOverlapSize}
        handleFileSelected={handleFileSelected}
        handlePrepare={handlePrepare}
        handleIndexInfo={handleIndexInfo}
        docLoading={docLoading}
        docStatus={docStatus}
        indexInfo={indexInfo}
        documentStage={documentStage}
      />

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiUrl={apiUrl}
        setApiUrl={(value) => { setApiUrl(value); setApiBaseUrl(value); }}
        projectId={projectId}
        setProjectId={setProjectId}
        serverStatus={serverStatus}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   App — Root component that handles auth gating.
   All hooks are called unconditionally here.
   ═══════════════════════════════════════════════════════ */
export default function App() {
  const [authed, setAuthed] = useState(() => !!localStorage.getItem('auth_token'));
  const [authUser, setAuthUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('auth_user') || 'null'); } catch { return null; }
  });

  // Restore token on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('auth_token');
    if (savedToken) setAuthToken(savedToken);
  }, []);

  function handleAuthSuccess(data) {
    setAuthToken(data.token);
    setAuthed(true);
    setAuthUser(data.user);
  }

  function handleLogout() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    setAuthToken(null);
    setAuthed(false);
    setAuthUser(null);
  }

  if (!authed) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  return <Workspace onLogout={handleLogout} />;
}
