# AI Workspace — Unified Agent Frontend

A clean ChatGPT-style frontend for the Mini RAG / Secretary AI backend.

## What changed

- One main chat only.
- Every user message goes to the Agent endpoint: `/api/v1/agent/chat`.
- The backend agent decides whether the request should use documents, Gmail, Calendar, reminders, or an approval-based action.
- `Knowledge` is no longer a separate chat tab.
- Files are managed from the `Files` button.
- Selecting a PDF/TXT uploads and processes it automatically.
- Document search indexing is available from `Enable document search` inside Files.

## Run

```bash
cd rag-frontend
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

Keep FastAPI running on:

```text
http://127.0.0.1:8000
```

## Notes

- Upload and process work without an AI key.
- Agent chat, document search, and smart answers need the backend AI provider to be configured.
- Use `OPENAI_API_KEY="dummy"` instead of Arabic placeholder text if you do not have a real key yet, to avoid header encoding errors.
