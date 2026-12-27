# BacMath AI

**Original Tunisian Baccalaureate math exercises with detailed corrections, delivered as a clean PDF in about 1.5 minutes.**

Built for students (single exercises for practice) and teachers (full exams with corrections). Section: Sciences Expérimentales.

**Live demo:** https://bacmath-web.mohamedbaccar62.workers.dev/
**Status:** live beta, built as a paid subscription service (students: 30 credits per month).

---

## What it does

1. The user picks a chapter, difficulty and points, or just types a request.
2. An AI pipeline searches real past Bac exams, then writes a new original exercise with a step-by-step solution in LaTeX.
3. A second AI model from a different family reviews the math.
4. The document is compiled into a PDF, and the user downloads it.

## Key results

| Metric | Result |
|---|---|
| Generation time | **7 min 12 s → about 1 min 30 s** (about 5x faster) |
| How | Found hidden reasoning tokens (about 90% of output) in the provider logs, then limited the model's reasoning effort |
| Output check | Sample exercise (complex numbers, 5 points) verified by hand: correct results, compiling LaTeX, correction and figure included |
| Cost per generation | about $0.047 before optimization, [AFTER: TO VERIFY] now |

## Architecture

```mermaid
flowchart LR
  U[User: React app] -->|JWT| E[Supabase Edge Function]
  E -->|start_job: credits and limits| DB[(Supabase Postgres)]
  E -->|secret header| N[n8n workflow]
  N --> G[Guard: is it math?]
  G --> R[RAG: Pinecone search over past Bac exams]
  R --> W[Generator LLM: writes exercise and solution in LaTeX]
  W --> V[Reviewer LLM: different model family]
  V --> P[PDF compilation API]
  P -->|status and PDF link| DB
  DB -->|Realtime| U
```

This repository contains the **frontend**. The AI pipeline (n8n workflow, prompts, vector database) runs on a private backend.

## Highlights

- **RAG pipeline:** official exam PDFs → OCR → one chunk per exercise → embeddings (2048 dimensions) → Pinecone.
- **Two-model generation:** one model writes, a model from another family reviews, which catches errors the first model cannot see.
- **Credits system in the database:** atomic credit consumption, automatic refund when a job fails, one active job per user, a global concurrency cap, and a stop button that cancels a job and refunds it.
- **Live progress:** the UI follows each job (queued → searching → reviewing → compiling → done) through Supabase Realtime, with polling as a fallback.
- **Security:** row-level security on every table, an Edge Function as the only gateway to the pipeline, a secret header on the webhook, the automation editor not exposed to the internet, and no secrets in the frontend.
- **Guardrails:** prompt length limit, off-topic requests rejected and refunded.
- **UI:** French interface, mobile-first layout, PDF card with download and open actions.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Hosting | Cloudflare Workers (static assets) |
| Backend | Supabase (Auth, Postgres, Row Level Security, Realtime, Edge Functions) |
| AI orchestration | n8n (self-hosted, Docker, AWS EC2, Caddy with automatic HTTPS) |
| AI | OpenRouter (generator and reviewer LLMs, embeddings), Pinecone |
| Documents | LaTeX compiled to PDF through an API |

## Generation monitoring

Run `npm run monitor` with a cached Supabase CLI and a linked project. The command queries the linked database in read-only mode. It reports jobs created in the past 24 hours, 7 days and 30 days. It runs on demand.

- Success means a completed job with an HTTP(S) PDF link. The report does not download files or track opens.
- The success rate excludes cancellations and unfinished jobs. An unfinished job older than 15 minutes counts as overdue.
- Median and 95th percentile times use seconds from creation to completion for successful jobs with valid timestamps. Check the sample size in `timed` before interpreting these numbers.
- Failure counts use categories only. Raw errors, prompts and links stay in the database. Deleted jobs disappear from the report.

## Roadmap

- Devoir and full exam modes (teachers), variants, `.tex` download
- Arabic interface (RTL)
- Payment flow (bank transfer receipt upload with admin approval, then an online gateway)
- Review of generated content by math teachers

## Author

Built solo, end to end (product, AI pipeline, backend, frontend, deployment) by **Mohamed Baccar**.
[GitHub](https://github.com/mohamedbaccar62-ops) 
