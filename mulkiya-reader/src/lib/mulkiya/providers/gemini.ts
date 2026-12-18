import "server-only";
import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import { MulkiyaExtractionError, type CardImage } from "../errors";
import { SYSTEM_PROMPT, USER_INSTRUCTION } from "../prompt";
import { extractionJsonSchema, parseExtraction, type MulkiyaExtraction } from "../schema";

const MODEL = process.env.MULKIYA_GEMINI_MODEL ?? "gemini-3.8-flash";

let client: GoogleGenAI | null = null;
function getClient() {
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

/** Reads the card with Google Gemini (has a free tier: get a key at aistudio.google.com). */
export async function extractWithGemini(images: CardImage[]): Promise<MulkiyaExtraction> {
  const parts: Part[] = [];
  images.forEach((img, i) => {
    parts.push({ text: `File ${i + 1}:` });
    parts.push({ inlineData: { mimeType: img.mediaType, data: img.base64 } });
  });
  parts.push({ text: USER_INSTRUCTION });

  let text: string | undefined;
  try {
    const response = await getClient().models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseJsonSchema: extractionJsonSchema(),
        temperature: 0,
      },
    });
    text = response.text;
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 429) {
        throw new MulkiyaExtractionError("The reader is busy (free limit reached). Please try again in a minute.", 429);
      }
      if (err.status === 401 || err.status === 403) {
        throw new MulkiyaExtractionError("Server is missing a valid GEMINI_API_KEY.", 500);
      }
      if (err.status === 400) {
        throw new MulkiyaExtractionError("The photo could not be processed. Please take it again.", 400);
      }
      throw new MulkiyaExtractionError("The AI service had a problem. Please try again.", 502);
    }
    throw err;
  }

  if (!text) {
    // Empty answer: usually blocked by a safety filter or cut off.
    throw new MulkiyaExtractionError("The card could not be read. Please take the photos again.", 422);
  }
  try {
    return parseExtraction(JSON.parse(text));
  } catch {
    throw new MulkiyaExtractionError("The card could not be read. Please try again.", 502);
  }
}
