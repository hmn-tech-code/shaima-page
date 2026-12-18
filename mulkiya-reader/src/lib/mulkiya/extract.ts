import "server-only";
import { MulkiyaExtractionError, type CardImage } from "./errors";
import { MOCK_EXTRACTION } from "./mock";
import { normalizeExtraction } from "./normalize";
import { extractWithAnthropic } from "./providers/anthropic";
import { extractWithGemini } from "./providers/gemini";
import type { MulkiyaScanResult } from "./schema";

export { MulkiyaExtractionError, type CardImage } from "./errors";

type Provider = "gemini" | "anthropic" | "mock";

/**
 * Which AI reads the card:
 * - MULKIYA_PROVIDER=gemini | anthropic | mock, if set
 * - otherwise Gemini when GEMINI_API_KEY is set, then Claude when ANTHROPIC_API_KEY is set
 */
function pickProvider(): Provider {
  if (process.env.MULKIYA_MOCK === "1") return "mock";
  const chosen = process.env.MULKIYA_PROVIDER as Provider | undefined;
  if (chosen === "gemini" || chosen === "anthropic" || chosen === "mock") return chosen;
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  throw new MulkiyaExtractionError("No AI key on the server: set GEMINI_API_KEY (free) or ANTHROPIC_API_KEY.", 500);
}

/**
 * Sends the front and back photos (or the MOI PDF) to the AI and returns
 * cleaned form data. Pass one or two files; the order does not matter.
 */
export async function extractMulkiya(images: CardImage[]): Promise<MulkiyaScanResult> {
  if (images.length === 0) throw new MulkiyaExtractionError("No images were sent.", 400);

  const provider = pickProvider();
  const raw =
    provider === "mock"
      ? MOCK_EXTRACTION
      : provider === "gemini"
        ? await extractWithGemini(images)
        : await extractWithAnthropic(images);

  return normalizeExtraction(raw);
}
