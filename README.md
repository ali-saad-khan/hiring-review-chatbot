# Hiring review chatbot: Excel & Cost Accountant

Upload resumes (PDF), get a ranking calculated by code, and ask questions answered with citations.

## How it works

```
PDF -> text -> contact details redacted -> AI extracts jobs, degree and Excel statements with quotes
    -> code drops any quote that is not in the resume -> code scores and ranks -> table, Excel, Q&A
```

The AI never sets points, gates or ranks. All of that is in `src/lib/scoring.ts`, covered by `src/lib/scoring.test.ts`.

| Part | File |
|---|---|
| PDF reading, unreadable files | `src/lib/pdf.ts` |
| Extraction prompt and schema | `src/lib/extract.ts` |
| Quote checking, instruction detection | `src/lib/verify.ts` |
| Scoring rules | `src/lib/scoring.ts` |
| Ranking, duplicates, Excel | `src/lib/report.ts` |
| Questions and answers | `src/lib/ask.ts` |

## Run it

Needs Node 22 and a free [Groq](https://console.groq.com) API key.

```bash
npm install
cp .env.example .env     # set GROQ_API_KEY, and APP_PASSWORD for any deployed copy
npm run dev              # http://localhost:3000
npm test                 # scoring rules
```

Batch processing: put PDFs in `resumes/`, then `npm run batch` and `npx tsx scripts/export.ts` (writes `output/ranking.xlsx`).
The batch is resumable; results are cached in `data/cache` by file hash.

| Variable | Purpose |
|---|---|
| `GROQ_API_KEY` | Required |
| `APP_PASSWORD` | Password for the whole site. A deployed copy refuses to serve without it |

## Reviewer corrections

Open a candidate and change a rating or gate. A reason is required; the score and ranking are recalculated, and the change
appears in the candidate's notes and the Excel Evidence tab. Corrections live in the current browser tab.

## Models and limits

Open-weight models on Groq's free tier: `gpt-oss-120b` and `qwen3.8-27b` for extraction, `gpt-oss-20b` first for questions and only as a last resort for extraction.
The free tier has small per-minute and daily limits, so uploading many new resumes at once is slow: the app waits and retries.
Files that were already processed load from the cache immediately.

## Assumptions where the rules are silent

- Year-only dates: months are not guessed. If a job cannot be proven to reach 12 months, its duty is Maybe at most.
- Excel gate: Power Query, PivotTables with advanced lookups, or a described Excel build count. A single lone technique stays Unverified.
- Vendor AP from a job under 12 months is excluded by tenure, like other duties.
- A bachelor's degree naming another field is a documented mismatch; one naming no field is Unverified.

## Data handling

Resumes, extracted results and exports are not committed. Email addresses, phone numbers and links are removed before text is sent to the model.
Names and other resume content are still sent, so Zero Data Retention should be enabled in Groq. `testdata/` holds only made-up files.
