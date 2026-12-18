# Mulkiya reader (UAE vehicle registration card)

Opens the phone camera, photographs the **front and back** of a UAE mulkiya, reads it with an AI vision model, and fills an editable form. It reads both the English and the Arabic values.

It works with **Google Gemini (free tier, the default)** or **Anthropic Claude (paid)**. Pick one by setting its key. The user checks the values and presses Confirm, and your code receives clean JSON.

Users can also upload the **registration PDF from the MOI app** ("Registration Card / ملكية مركبة", both sides on one page) instead of taking photos.

Built for the Next.js + TypeScript + Prisma stack. It runs on its own as a demo, and the files copy straight into the main project.

## How it works

1. **Camera** (`CameraCapture.tsx`): live rear camera with a card-shaped frame. Only the area inside the frame is sent, resized to at most 1800 px as a JPEG. If live video is unavailable (plain http, permission denied, old browser), it falls back to the phone's own camera app or a gallery upload. iPhone HEIC photos are converted to JPEG in the browser. A PDF is sent as it is.
2. **API route** (`app/api/mulkiya/scan/route.ts`): receives `front` and `back` as multipart form data (photos, or one PDF), checks type and size, and calls the AI.
3. **AI extraction** (`lib/mulkiya/extract.ts` picks the provider; `providers/gemini.ts` and `providers/anthropic.ts` share one prompt in `prompt.ts`): one request with both images. The prompt describes the real card row by row (labels, which value sits in which half of a row). The answer is constrained to a zod schema (`lib/mulkiya/schema.ts`), so it is always valid JSON with known fields. The model copies values **exactly as printed** and returns `null` instead of guessing; code does all the reformatting, so it is predictable and tested.
4. **Cleanup** (`lib/mulkiya/normalize.ts`, unit tested): dates like `07-OCT-27` or `14/03/2025` become `2027-10-07`; the plate `1 / 43462` is split into code `1` and number `43462`; Arabic-only values are mapped (`استيشن` → `STATION WAGON`, `ضد الغير` → `Third party`); Arabic digits become 0-9; common OCR mistakes in 17-character VINs are fixed (O→0, I→1). It warns about expired registration or insurance, bad years and non-standard chassis numbers.
5. **Review form** (`MulkiyaScanner.tsx`): Arabic (RTL) or English. Uncertain fields are highlighted in amber with a "Check" badge. The user can edit everything before confirming.

## Run the demo

```bash
npm install
cp .env.example .env.local     # put your GEMINI_API_KEY (free) or ANTHROPIC_API_KEY in it
npm run dev
```

Open http://localhost:3000 on a computer. To test on a phone, the page must be served over **HTTPS**, because browsers only allow live camera access on https or localhost. Deploy to Vercel, or use a tunnel such as `ngrok http 3000`. On plain http the scanner still works, through the phone's camera app instead of the live frame.

`MULKIYA_MOCK=1` returns fake data without calling the AI, which is useful for UI work and demos.

```bash
npm test          # unit tests (cleanup logic, Gemini request/answer with a faked network)
npm run build     # type-check and production build
```

## Copy into the main app

Copy these into the main Next.js project (same paths, using the `@/` → `src/` alias):

```
src/lib/mulkiya/            schema.ts, normalize.ts, extract.ts, errors.ts, prompt.ts, mock.ts, image.ts, labels.ts
src/lib/mulkiya/providers/  gemini.ts, anthropic.ts
src/components/mulkiya/     MulkiyaScanner.tsx, CameraCapture.tsx, MulkiyaScanner.module.css
src/app/api/mulkiya/scan/   route.ts
```

Install the dependencies: `npm install @google/genai zod server-only` (add `@anthropic-ai/sdk` only if you use Claude; otherwise delete `providers/anthropic.ts` and its two lines in `extract.ts`).

Then use it on any page:

```tsx
"use client";
import { MulkiyaScanner } from "@/components/mulkiya/MulkiyaScanner";

<MulkiyaScanner
  lang="ar"
  // Optional: only show the fields this screen needs (all fields are still returned)
  fields={["make", "modelName", "modelYear", "chassisNumber", "engineNumber", "color"]}
  onComplete={(data, photos) => {
    // data.make, data.modelName, data.modelYear, data.chassisNumber ...
    // e.g. pre-fill the "request a part" form, or POST to your API to save it
  }}
  onCancel={() => router.back()}
/>
```

`prisma/mulkiya.prisma` contains a `VehicleRegistration` model to paste into `schema.prisma`.

## Returned data

```jsonc
{
  "data": {
    "make": "AUDI", "modelName": "Q 8", "modelYear": "2019",
    "bodyType": "STATION WAGON", "color": "WHITE",
    "chassisNumber": "WA1ZZZF18KD000000", "engineNumber": "DCB000000",
    "origin": "SLOVAKIA", "seats": "5", "emptyWeightKg": "2200", "grossWeightKg": "2750",
    "plateNumber": "12345", "plateCode": "1", "plateCategory": "PRIVATE", "plateEmirate": "Sharjah",
    "trafficCodeNumber": "1000000001",
    "registrationDate": "2022-02-20", "expiryDate": "2027-10-07", "remarks": null,
    "ownerNameAr": "...", "ownerNameEn": "...", "nationality": "ALGERIAN",
    "insuranceCompany": "شركة ... للتأمين", "insuranceType": "Third party",
    "insurancePolicyNumber": "...", "insuranceExpiryDate": "2027-11-07",
    "mortgagedBy": "بنك ..."
  },
  "warnings": [{ "field": "engineNumber", "code": "uncertain", "message": "Please double check this value." }],
  "uncertainFields": ["engineNumber"]
}
```

Every value is a string or `null`. Insurance company and mortgage bank are usually printed in Arabic only and are returned as printed.

## Settings (`.env.local`)

| Variable | Default | Notes |
|---|---|---|
| `GEMINI_API_KEY` | | Free key from https://aistudio.google.com/apikey. Server only: never put it in a `NEXT_PUBLIC_` variable. |
| `MULKIYA_GEMINI_MODEL` | `gemini-3.8-flash` | Newest Flash model with a free tier. |
| `ANTHROPIC_API_KEY` | | Paid. Use instead of Gemini if you need more accuracy on poor photos. |
| `MULKIYA_MODEL` | `claude-opus-5-5` | Claude model. `claude-sonnet-5-5` is cheaper and faster, but test it on real cards first. |
| `MULKIYA_EFFORT` | `medium` | Claude only. `low` is faster; `high` is more careful on poor photos. |
| `MULKIYA_PROVIDER` | auto | `gemini`, `anthropic` or `mock`. Auto uses Gemini if its key is set, then Claude. |
| `MULKIYA_MOCK` | off | `1` returns fake data. |

### Gemini free tier: read this before going live

- **Your data trains Google's models.** On the free tier, Google's terms say content sent to the API is used to improve their products, and may be read by human reviewers. A mulkiya has the owner's name, nationality and insurance policy number. This is fine for testing with your own card. For real customers, switch the Google project to the **paid tier** (enable billing in AI Studio), where content is not used for training. The code doesn't change, and the cost is still very low, a small fraction of a cent per card on Flash.
- **Rate limits.** The free tier allows only a limited number of requests per minute and per day. When it is used up, the scanner shows "The reader is busy (free limit reached)".

### Claude

The Claude request turns on server-side refusal fallbacks (`fallbacks: "default"`). If a safety filter ever wrongly declines a card, the API retries on a fallback model instead of failing. Cost is roughly a few US cents per card on Opus 5.5.

## Before going live (TODO in the main app)

- **Auth and rate limit** on `/api/mulkiya/scan`. Every call uses your AI quota or money, so only logged-in users should reach it, with a few scans per minute at most.
- **Privacy:** the card contains the owner's name and nationality. The route does not store the photos. If you keep them, use private storage and tell users. Save only the fields you need, such as the vehicle fields for spare parts.
- **Hosting timeout:** a scan takes about 5-20 s. `maxDuration = 60` is set for Vercel; other hosts need a similar limit.
- **Test with real cards from several emirates** (Dubai, Abu Dhabi, Sharjah, and so on). Old and new card designs differ, and the prompt is written to search both images for every field.
