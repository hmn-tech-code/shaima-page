# Mulkiya reader (UAE vehicle registration card)

Opens the phone camera, photographs the **front and back** of a UAE mulkiya, reads it with Claude (vision + structured output), and fills an editable form. The user checks the values and presses Confirm, and your code receives clean JSON.

Built for the Next.js + TypeScript + Prisma stack. It runs on its own as a demo, and the files copy straight into the main project.

## How it works

1. **Camera** (`CameraCapture.tsx`): live rear camera with a card-shaped frame. Only the area inside the frame is sent, resized to at most 1800 px as a JPEG. If live video is unavailable (plain http, permission denied, old browser), it falls back to the phone's own camera app or a gallery upload. iPhone HEIC photos are converted to JPEG in the browser.
2. **API route** (`app/api/mulkiya/scan/route.ts`): receives `front` and `back` as multipart form data, checks type and size, and calls Claude.
3. **AI extraction** (`lib/mulkiya/extract.ts`): one request with both images. The answer is constrained to a zod schema (`lib/mulkiya/schema.ts`), so it is always valid JSON with known fields. The model is told to return `null` instead of guessing and to list fields it is unsure of.
4. **Cleanup** (`lib/mulkiya/normalize.ts`, unit tested): Arabic digits become 0-9, dates go from DD/MM/YYYY to YYYY-MM-DD, common OCR mistakes in 17-character VINs are fixed (O→0, I→1), plate emirates are normalised, and the code warns about expired registration or insurance, bad years and non-standard chassis numbers.
5. **Review form** (`MulkiyaScanner.tsx`): Arabic (RTL) or English. Uncertain fields are highlighted in amber with a "Check" badge. The user can edit everything before confirming.

## Run the demo

```bash
npm install
cp .env.example .env.local     # put your ANTHROPIC_API_KEY in it
npm run dev
```

Open http://localhost:3000 on a computer. To test on a phone, the page must be served over **HTTPS**, because browsers only allow live camera access on https or localhost. Deploy to Vercel, or use a tunnel such as `ngrok http 3000`. On plain http the scanner still works, through the phone's camera app instead of the live frame.

`MULKIYA_MOCK=1` returns fake data without calling the AI, which is useful for UI work and demos.

```bash
npm test          # unit tests for the cleanup logic
npm run build     # type-check and production build
```

## Copy into the main app

Copy these into the main Next.js project (same paths, using the `@/` → `src/` alias):

```
src/lib/mulkiya/            schema.ts, normalize.ts, extract.ts, image.ts, labels.ts
src/components/mulkiya/     MulkiyaScanner.tsx, CameraCapture.tsx, MulkiyaScanner.module.css
src/app/api/mulkiya/scan/   route.ts
```

Install the dependencies: `npm install @anthropic-ai/sdk zod server-only`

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
    "make": "TOYOTA", "modelName": "LAND CRUISER", "modelYear": "2022",
    "bodyType": "STATION WAGON", "color": "WHITE",
    "chassisNumber": "JTMHV01J0N4012345", "engineNumber": "1VD...",
    "origin": "Japan", "seats": "8", "emptyWeightKg": "2585", "grossWeightKg": "3300",
    "plateNumber": "12345", "plateCode": "A", "plateEmirate": "Dubai",
    "trafficCodeNumber": "50123456",
    "registrationDate": "2025-03-14", "expiryDate": "2027-03-13",
    "ownerNameAr": "...", "ownerNameEn": "...", "nationality": "United Arab Emirates",
    "insuranceCompany": "...", "insurancePolicyNumber": "...",
    "insuranceExpiryDate": "2027-03-13", "mortgagedBy": null
  },
  "warnings": [{ "field": "engineNumber", "code": "uncertain", "message": "Please double check this value." }],
  "uncertainFields": ["engineNumber"]
}
```

Every value is a string or `null`.

## Settings (`.env.local`)

| Variable | Default | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | (required) | Server only. Never put it in a `NEXT_PUBLIC_` variable. |
| `MULKIYA_MODEL` | `claude-opus-5-5` | The most accurate model for reading small print such as chassis numbers. `claude-sonnet-5-5` is cheaper and faster, but test it on real cards first. |
| `MULKIYA_EFFORT` | `medium` | `low` is faster; `high` is more careful on poor photos. |
| `MULKIYA_MOCK` | off | `1` returns fake data. |

The request turns on server-side refusal fallbacks (`fallbacks: "default"`). If a safety filter ever wrongly declines a card, the API retries on a fallback model instead of failing. Remove those two lines in `extract.ts` if you don't want this.

**Cost:** about two images plus a short answer per scan, roughly a few US cents per card on Opus 5.5.

## Before going live (TODO in the main app)

- **Auth and rate limit** on `/api/mulkiya/scan`. Every call costs money, so only logged-in users should reach it, with a few scans per minute at most.
- **Privacy:** the card contains the owner's name and nationality. The route does not store the photos. If you keep them, use private storage and tell users. Save only the fields you need, such as the vehicle fields for spare parts.
- **Hosting timeout:** a scan takes about 5-20 s. `maxDuration = 60` is set for Vercel; other hosts need a similar limit.
- **Test with real cards from several emirates** (Dubai, Abu Dhabi, Sharjah, and so on). Old and new card designs differ, and the prompt is written to search both images for every field.
