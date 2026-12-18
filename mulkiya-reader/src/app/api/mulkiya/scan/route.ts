import { NextResponse } from "next/server";
import { extractMulkiya, MulkiyaExtractionError, type CardImage } from "@/lib/mulkiya/extract";

export const runtime = "nodejs";
// Reading a card usually takes 5-20 seconds.
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // the AI accepts images up to 5 MB
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

/**
 * POST /api/mulkiya/scan
 * multipart/form-data with fields "front" and/or "back": photos of each side,
 * or the Ministry of Interior PDF in "front" (it holds both sides).
 * Returns { data, warnings, uncertainFields }.
 *
 * TODO (your app): check that the user is logged in and rate-limit this route,
 * because every call costs money.
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Send the photos as multipart/form-data." }, { status: 400 });
  }

  const images: CardImage[] = [];
  for (const side of ["front", "back"] as const) {
    const file = form.get(side);
    if (!file || typeof file === "string") continue;
    if (!ALLOWED.has(file.type)) {
      return NextResponse.json({ error: `The ${side} file must be a JPEG, PNG or WebP photo, or a PDF.` }, { status: 400 });
    }
    const max = file.type === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (file.size > max) {
      return NextResponse.json({ error: `The ${side} file is larger than ${max / 1024 / 1024} MB.` }, { status: 413 });
    }
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    images.push({ base64, mediaType: file.type as CardImage["mediaType"] });
  }

  if (images.length === 0) {
    return NextResponse.json({ error: "Add at least one photo of the card." }, { status: 400 });
  }

  try {
    const result = await extractMulkiya(images);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof MulkiyaExtractionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("mulkiya scan failed", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
