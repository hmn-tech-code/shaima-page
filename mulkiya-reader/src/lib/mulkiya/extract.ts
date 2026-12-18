import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MulkiyaExtractionSchema, type MulkiyaExtraction, type MulkiyaScanResult } from "./schema";
import { normalizeExtraction } from "./normalize";

export type CardImage = {
  /** Base64 data without the "data:image/...;base64," prefix */
  base64: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
};

const MODEL = process.env.MULKIYA_MODEL ?? "claude-opus-5-5";
const EFFORT = (process.env.MULKIYA_EFFORT ?? "medium") as "low" | "medium" | "high";

const SYSTEM_PROMPT = `You read UAE vehicle registration cards (Mulkiya, "رخصة مركبة" / "Vehicle License") from phone photos and copy the printed values into a form.

The card is bilingual (Arabic and English). Typical layout, which can vary by emirate and card version, so look for every field on both images:
- Front: emirate and plate (number + code/category), T.C. No. (رقم المرور), Owner (المالك) in Arabic and/or English, Nationality (الجنسية), Exp. Date (تاريخ الانتهاء), Reg. Date (تاريخ التسجيل), Ins. Exp. (انتهاء التأمين), insurance company, Policy No. (رقم الوثيقة), Mortgaged by (مرهونة لدى).
- Back: Model (سنة الصنع) which is the MODEL YEAR, No. of Passengers (عدد الركاب), Origin (بلد الصنع), Veh. Color (اللون), Veh. Type / class (نوع المركبة), make and model name, Empty Weight (الوزن فارغ), G.V.W. (الوزن الإجمالي), Engine No. (رقم المحرك), Chassis No. (رقم القاعدة / رقم الشاصي).

Rules:
- Copy values exactly as printed. Never invent, complete or guess a value. If a value is missing, cut off, blurry or hidden by glare, return null.
- Put every field you are not fully sure of in uncertainFields (for example one unclear character in the chassis number).
- Chassis and engine numbers: copy every character in order; check carefully for confusions such as 0/O/D, 1/I/L, 5/S, 8/B, 2/Z.
- Dates: UAE cards print day first (DD/MM/YYYY). Return dates as YYYY-MM-DD.
- Use Western digits (0-9) in all numbers, even when the card shows Arabic-Indic digits.
- Text fields such as make, colour, nationality and origin: return the English value if printed, otherwise translate the Arabic value to English. Owner names: return each language exactly as printed.
- If "Veh. Type" holds both make and model (e.g. "TOYOTA LAND CRUISER"), split it into make and modelName.
- Set isMulkiya to false if the images are not a UAE vehicle registration card (for example a driving licence or Emirates ID), and leave the fields null.
- Set frontSideFound / backSideFound according to which sides you can actually see.
- Use notes for a short message to the user about photo problems (glare, blur, cut off). Otherwise null.`;

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  return client;
}

export class MulkiyaExtractionError extends Error {
  constructor(
    message: string,
    public readonly status: number = 500,
  ) {
    super(message);
  }
}

/**
 * Sends the front and back photos to Claude and returns cleaned form data.
 * Pass one or two images; the order does not matter.
 */
export async function extractMulkiya(images: CardImage[]): Promise<MulkiyaScanResult> {
  if (images.length === 0) throw new MulkiyaExtractionError("No images were sent.", 400);

  if (process.env.MULKIYA_MOCK === "1") return normalizeExtraction(MOCK_EXTRACTION);

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  images.forEach((img, i) => {
    content.push({ type: "text", text: `Image ${i + 1}:` });
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } });
  });
  content.push({ type: "text", text: "Read this vehicle registration card and fill in every field." });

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

  return normalizeExtraction(response.parsed_output);
}

/** Fake answer used when MULKIYA_MOCK=1, so the UI can be built without an API key. */
const MOCK_EXTRACTION: MulkiyaExtraction = {
  isMulkiya: true,
  frontSideFound: true,
  backSideFound: true,
  plateNumber: "12345",
  plateCode: "A",
  plateEmirate: "Dubai",
  trafficCodeNumber: "50123456",
  ownerNameEn: "TEST OWNER NAME",
  ownerNameAr: "اسم المالك للتجربة",
  nationality: "United Arab Emirates",
  registrationDate: "2025-03-14",
  expiryDate: "2027-03-13",
  insuranceExpiryDate: "2027-03-13",
  insuranceCompany: "TEST INSURANCE CO",
  insurancePolicyNumber: "P-000000",
  mortgagedBy: null,
  make: "TOYOTA",
  modelName: "LAND CRUISER",
  modelYear: "2022",
  bodyType: "STATION WAGON",
  color: "WHITE",
  chassisNumber: "JTMHV01J0N4000000",
  engineNumber: "1VD0000000",
  origin: "Japan",
  seats: "8",
  emptyWeightKg: "2585",
  grossWeightKg: "3300",
  uncertainFields: ["engineNumber"],
  notes: null,
};
