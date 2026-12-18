import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MulkiyaExtractionSchema, type MulkiyaExtraction, type MulkiyaScanResult } from "./schema";
import { normalizeExtraction } from "./normalize";

export type CardImage = {
  /** Base64 data without the "data:...;base64," prefix */
  base64: string;
  /** A photo of one side, or the Ministry of Interior PDF (both sides on one page). */
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
};

const MODEL = process.env.MULKIYA_MODEL ?? "claude-opus-5-5";
const EFFORT = (process.env.MULKIYA_EFFORT ?? "medium") as "low" | "medium" | "high";

const SYSTEM_PROMPT = `You read UAE vehicle registration cards (ملكية مركبة / رخصة مركبة, "Vehicle License" / "Registration Card") from phone photos or the Ministry of Interior PDF, and copy the printed values into a form.

The card is bilingual: English labels on the left, Arabic labels on the right, values in the middle. Some values are printed in Arabic only. Current cards look like this (older cards and other emirates can differ slightly, so look for every field on every image):

FRONT ("Vehicle License / رخصة مركبة"), one row per line:
- Traffic Plate No. / رقم اللوحة: "code / number", e.g. "1 / 43462" means plateCode "1" and plateNumber "43462"
- Place of Issue / جهة الترخيص: the emirate, e.g. SHARJAH
- T.C. No. (الرمز المروري) on the left half, and صنف اللوحة (plate category, e.g. PRIVATE) on the right half of the same row
- المالك: owner name in Arabic; Owner: owner name in English on the next row
- Nationality / الجنسية
- Exp. Date (إنتهاء الترخيص) on the left half, Reg. Date (تاريخ الترخيص) on the right half
- Ins. Exp. (إنتهاء التأمين) on the left half, مؤمنة لدى (insurance company, usually Arabic only) on the right half
- Policy No. (رقم الوثيقة) on the left half, نوع التأمين (insurance type, e.g. ضد الغير) on the right half
- Mortgage By / جهة الرهن: bank name, may be Arabic only or empty
- ملاحظات: remarks, usually empty

BACK ("Vehicle Information / بيانات المركبة"):
- Model (سنة الصنع) = the MODEL YEAR, e.g. 2019; Num. of Pass. / عدد الركاب on the same row
- Origin / بلد الصنع: country of manufacture
- صنف المركبة (body type, often Arabic only, e.g. استيشن) on the left half, لون المركبة (colour) on the right half
- Veh. Type / نوع المركبة: make and model together, e.g. "AUDI Q 8" means make "AUDI" and modelName "Q 8"
- G.V.W. (الوزن الاجمالي) on the left half, Empty Weight (الوزن فارغة) on the right half
- Eng. No. / رقم المحرك
- Chassis No. / رقم القاعدة: the VIN, usually 17 characters

Rules:
- Copy values exactly as printed, including dates (e.g. "07-OCT-27") and Arabic-only values. Do not translate, reformat or complete them.
- Never invent or guess a value. If a value is empty, missing, cut off, blurry or hidden by glare, return null.
- Put every field you are not fully sure of in uncertainFields, for example when one character of the chassis number is unclear.
- Chassis and engine numbers: copy every character in order, and check carefully for look-alike characters: 0/O/D/Q, 1/I/L, 5/S, 8/B, 2/Z, 6/G.
- Use Western digits (0-9) in numbers, even when the card shows Arabic-Indic digits.
- Labels are not values: never return a label such as "الرمز المروري" as a value.
- Set isMulkiya to false if the images are not a UAE vehicle registration card (for example a driving licence or Emirates ID), and leave the fields null.
- Set frontSideFound / backSideFound according to which sides you can actually see. A Ministry of Interior PDF usually shows both sides on one page.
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
 * Sends the front and back photos (or the MOI PDF) to Claude and returns
 * cleaned form data. Pass one or two files; the order does not matter.
 */
export async function extractMulkiya(images: CardImage[]): Promise<MulkiyaScanResult> {
  if (images.length === 0) throw new MulkiyaExtractionError("No images were sent.", 400);

  if (process.env.MULKIYA_MOCK === "1") return normalizeExtraction(MOCK_EXTRACTION);

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  images.forEach((img, i) => {
    content.push({ type: "text", text: `File ${i + 1}:` });
    if (img.mediaType === "application/pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: img.base64 } });
    } else {
      content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } });
    }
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
  // Same formats as a real card ("code / number", "07-OCT-27", Arabic-only values)
  plateNumber: "1 / 12345",
  plateCode: null,
  plateCategory: "PRIVATE",
  plateEmirate: "SHARJAH",
  trafficCodeNumber: "1000000001",
  ownerNameEn: "TEST OWNER NAME",
  ownerNameAr: "اسم المالك للتجربة",
  nationality: "EMIRATI",
  registrationDate: "20-FEB-25",
  expiryDate: "19-FEB-27",
  insuranceExpiryDate: "19-MAR-27",
  insuranceCompany: "شركة التأمين للتجربة",
  insurancePolicyNumber: "1000000000000001",
  insuranceType: "ضد الغير",
  mortgagedBy: null,
  remarks: null,
  make: "AUDI",
  modelName: "Q 8",
  modelYear: "2019",
  bodyType: "استيشن",
  color: "WHITE",
  chassisNumber: "WA1ZZZF10KD000000",
  engineNumber: "DCB000000",
  origin: "SLOVAKIA",
  seats: "5",
  emptyWeightKg: "2200",
  grossWeightKg: "2750",
  uncertainFields: ["engineNumber"],
  notes: null,
};
