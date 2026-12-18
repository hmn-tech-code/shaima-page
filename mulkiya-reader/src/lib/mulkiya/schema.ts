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
  "mortgagedBy",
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

  plateNumber: s().describe("Digits of the plate number only, e.g. 12345"),
  plateCode: s().describe("Plate code / letter / category, e.g. A, 15, AA, Private 1"),
  plateEmirate: s().describe("Emirate of the plate, in English, e.g. Dubai, Abu Dhabi, Sharjah"),
  trafficCodeNumber: s().describe("T.C. No. / رقم المرور"),
  ownerNameEn: s().describe("Owner name in English as printed"),
  ownerNameAr: s().describe("Owner name in Arabic as printed"),
  nationality: s().describe("Owner nationality in English"),
  registrationDate: s().describe("Reg. Date as YYYY-MM-DD"),
  expiryDate: s().describe("Exp. Date as YYYY-MM-DD"),
  insuranceExpiryDate: s().describe("Ins. Exp. as YYYY-MM-DD"),
  insuranceCompany: s(),
  insurancePolicyNumber: s().describe("Policy No."),
  mortgagedBy: s().describe("Bank / lender the car is mortgaged to, or null"),

  make: s().describe("Manufacturer, e.g. TOYOTA, NISSAN"),
  modelName: s().describe("Model name, e.g. LAND CRUISER, PATROL"),
  modelYear: s().describe("Model year (the card's 'Model' field), 4 digits"),
  bodyType: s().describe("Body / vehicle class, e.g. STATION WAGON, SALOON, PICK UP"),
  color: s().describe("Vehicle colour in English"),
  chassisNumber: s().describe("Chassis No. / VIN exactly as printed"),
  engineNumber: s().describe("Engine No. exactly as printed"),
  origin: s().describe("Country of origin / manufacture"),
  seats: s().describe("Number of passengers / seats"),
  emptyWeightKg: s().describe("Empty weight in kg, digits only"),
  grossWeightKg: s().describe("G.V.W. in kg, digits only"),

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
