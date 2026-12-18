import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MulkiyaExtractionError, type CardImage } from "../errors";
import { SYSTEM_PROMPT, USER_INSTRUCTION } from "../prompt";
import { MulkiyaExtractionSchema, type MulkiyaExtraction } from "../schema";

const MODEL = process.env.MULKIYA_MODEL ?? "claude-opus-5-5";
const EFFORT = (process.env.MULKIYA_EFFORT ?? "medium") as "low" | "medium" | "high";

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  return client;
}

/** Reads the card with Claude (paid, most accurate on poor photos). */
export async function extractWithAnthropic(images: CardImage[]): Promise<MulkiyaExtraction> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  images.forEach((img, i) => {
    content.push({ type: "text", text: `File ${i + 1}:` });
    if (img.mediaType === "application/pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: img.base64 } });
    } else {
      content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } });
    }
  });
  content.push({ type: "text", text: USER_INSTRUCTION });

  let response;
  try {
    response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
      output_config: { effort: EFFORT, format: zodOutputFormat(MulkiyaExtractionSchema) },
      // If a safety filter wrongly declines the request, the API retries it on
      // a fallback model instead of failing.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      throw new MulkiyaExtractionError("The reader is busy. Please try again in a minute.", 429);
    }
    if (err instanceof Anthropic.AuthenticationError) {
      throw new MulkiyaExtractionError("Server is missing a valid ANTHROPIC_API_KEY.", 500);
    }
    if (err instanceof Anthropic.BadRequestError) {
      throw new MulkiyaExtractionError("The photo could not be processed. Please take it again.", 400);
    }
    if (err instanceof Anthropic.APIConnectionError) {
      throw new MulkiyaExtractionError("Could not reach the AI service. Check the internet connection.", 503);
    }
    throw err;
  }

  if (response.stop_reason === "refusal") {
    throw new MulkiyaExtractionError("The card could not be read. Please take the photos again.", 422);
  }
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new MulkiyaExtractionError("The card could not be read. Please try again.", 502);
  }
  return response.parsed_output;
}
