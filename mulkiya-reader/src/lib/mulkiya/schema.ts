import { z } from "zod";

/**
 * Fields read from a UAE vehicle registration card (Mulkiya / رخصة مركبة).
 *
 * Every field is nullable: the AI must return null instead of guessing when a
 * value is missing, cut off, blurry or covered by glare.
 */
export const MULKIYA_FIELDS = [
  // Front side
  "plateNumber",
  "plateCode",
  "plateCategory",
  "plateEmirate",
  "trafficCodeNumber",
  "ownerNameEn",
  "ownerNameAr",
  "nationality",
  "registrationDate",
  "expiryDate",
  "insuranceExpiryDate",
  "insuranceCompany",
  "insurancePolicyNumber",
  "insuranceType",
  "mortgagedBy",
  "remarks",
  // Back side
  "make",
  "modelName",
  "modelYear",
  "bodyType",
  "color",
  "chassisNumber",
  "engineNumber",
  "origin",
  "seats",
  "emptyWeightKg",
  "grossWeightKg",
] as const;

export type MulkiyaField = (typeof MULKIYA_FIELDS)[number];

const s = () => z.string().nullable();

/** Shape the AI is constrained to return (structured output). */
export const MulkiyaExtractionSchema = z.object({
  isMulkiya: z
    .boolean()
    .describe("true only if the images show a UAE vehicle registration card"),
  frontSideFound: z.boolean(),
  backSideFound: z.boolean(),

  plateNumber: s().describe("Traffic Plate No. / رقم اللوحة: the number part only, e.g. 43462 from '1 / 43462'"),
  plateCode: s().describe("Code part of the plate before the slash, e.g. 1 from '1 / 43462', or AA"),
  plateCategory: s().describe("صنف اللوحة, e.g. PRIVATE, TAXI, COMMERCIAL"),
  plateEmirate: s().describe("Place of Issue / جهة الترخيص, e.g. SHARJAH, DUBAI, ABU DHABI"),
  trafficCodeNumber: s().describe("T.C. No. / الرمز المروري"),
  ownerNameEn: s().describe("Owner name in English as printed"),
  ownerNameAr: s().describe("المالك: owner name in Arabic as printed"),
  nationality: s().describe("Nationality / الجنسية as printed, e.g. ALGERIAN"),
  registrationDate: s().describe("Reg. Date / تاريخ الترخيص exactly as printed, e.g. 20-FEB-22"),
  expiryDate: s().describe("Exp. Date / إنتهاء الترخيص exactly as printed, e.g. 07-OCT-27"),
  insuranceExpiryDate: s().describe("Ins. Exp. / إنتهاء التأمين exactly as printed"),
  insuranceCompany: s().describe("مؤمنة لدى: insurance company exactly as printed (often Arabic only)"),
  insurancePolicyNumber: s().describe("Policy No. / رقم الوثيقة"),
  insuranceType: s().describe("نوع التأمين exactly as printed, e.g. ضد الغير or شامل"),
  mortgagedBy: s().describe("Mortgage By / جهة الرهن: bank exactly as printed, or null if empty"),
  remarks: s().describe("ملاحظات: remarks, or null if empty"),

  make: s().describe("Manufacturer from Veh. Type / نوع المركبة, e.g. AUDI from 'AUDI Q 8'"),
  modelName: s().describe("Rest of Veh. Type after the make, as printed, e.g. 'Q 8'"),
  modelYear: s().describe("Model / سنة الصنع (the model year), 4 digits"),
  bodyType: s().describe("صنف المركبة exactly as printed (often Arabic only), e.g. استيشن"),
  color: s().describe("لون المركبة as printed, e.g. WHITE"),
  chassisNumber: s().describe("Chassis No. / رقم القاعدة (VIN) exactly as printed"),
  engineNumber: s().describe("Eng. No. / رقم المحرك exactly as printed"),
  origin: s().describe("Origin / بلد الصنع as printed, e.g. SLOVAKIA"),
  seats: s().describe("Num. of Pass. / عدد الركاب"),
  emptyWeightKg: s().describe("Empty Weight / الوزن فارغة in kg, digits only"),
  grossWeightKg: s().describe("G.V.W. / الوزن الاجمالي in kg, digits only"),

  uncertainFields: z
    .array(z.enum(MULKIYA_FIELDS))
    .describe("Fields whose value you are not fully sure of (blur, glare, cut off)"),
  notes: z
    .string()
    .nullable()
    .describe("Short note for the user about image quality problems, or null"),
});

export type MulkiyaExtraction = z.infer<typeof MulkiyaExtractionSchema>;

/** Clean data returned to the browser and stored in the database. */
export type MulkiyaData = Record<MulkiyaField, string | null>;

export interface MulkiyaWarning {
  field?: MulkiyaField;
  code:
    | "not_mulkiya"
    | "missing_front"
    | "missing_back"
    | "uncertain"
    | "invalid_vin"
    | "invalid_date"
    | "invalid_year"
    | "registration_expired"
    | "insurance_expired"
    | "image_quality";
  message: string;
}

export interface MulkiyaScanResult {
  data: MulkiyaData;
  warnings: MulkiyaWarning[];
  /** Fields the user should double check (highlighted in the form). */
  uncertainFields: MulkiyaField[];
}

export function emptyMulkiyaData(): MulkiyaData {
  return Object.fromEntries(MULKIYA_FIELDS.map((f) => [f, null])) as MulkiyaData;
}

/** JSON Schema for providers that take a plain schema (Gemini). */
export function extractionJsonSchema(): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(MulkiyaExtractionSchema) as Record<string, unknown>;
  return schema;
}

/**
 * Validates an AI answer, forgiving small slips: missing fields become null
 * and unknown names in uncertainFields are dropped. Throws if it is not an object.
 */
export function parseExtraction(json: unknown): MulkiyaExtraction {
  if (!json || typeof json !== "object") throw new Error("AI answer is not an object");
  const obj = json as Record<string, unknown>;
  const known = new Set<string>(MULKIYA_FIELDS);
  const cleaned: Record<string, unknown> = {
    isMulkiya: obj.isMulkiya === true,
    frontSideFound: obj.frontSideFound === true,
    backSideFound: obj.backSideFound === true,
    uncertainFields: Array.isArray(obj.uncertainFields)
      ? obj.uncertainFields.filter((f): f is string => typeof f === "string" && known.has(f))
      : [],
    notes: typeof obj.notes === "string" ? obj.notes : null,
  };
  for (const f of MULKIYA_FIELDS) {
    const v = obj[f];
    cleaned[f] = typeof v === "string" ? v : typeof v === "number" ? String(v) : null;
  }
  return MulkiyaExtractionSchema.parse(cleaned);
}
