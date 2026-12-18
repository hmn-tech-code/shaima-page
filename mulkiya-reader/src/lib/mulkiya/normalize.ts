import {
  MULKIYA_FIELDS,
  type MulkiyaData,
  type MulkiyaExtraction,
  type MulkiyaField,
  type MulkiyaScanResult,
  type MulkiyaWarning,
} from "./schema";

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Arabic-Indic / Persian digits to 0-9 and trims spaces. */
export function toWesternDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
}

function clean(value: string | null | undefined): string | null {
  if (value == null) return null;
  const v = toWesternDigits(value).replace(/\s+/g, " ").trim();
  if (!v || /^(null|n\/a|na|-+|none)$/i.test(v)) return null;
  return v;
}

function digitsOnly(value: string | null): string | null {
  if (!value) return null;
  const d = value.replace(/[^0-9]/g, "");
  return d || null;
}

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12,
};

/** Two-digit years on the card: 00-69 are 2000s, 70-99 are 1900s. */
function fullYear(y: string): number {
  const n = Number(y);
  if (y.length === 4) return n;
  return n < 70 ? 2000 + n : 1900 + n;
}

/**
 * Accepts the formats seen on UAE cards and returns YYYY-MM-DD, or null if it
 * is not a real date:
 *   07-OCT-27, 07-Oct-2027, 7 OCT 2027   (current MOI cards)
 *   14/03/2025, 14-03-2025, 14.03.2025  (day first)
 *   2025-03-14
 */
export function normalizeDate(value: string | null): string | null {
  if (!value) return null;
  const v = toWesternDigits(value).trim().toUpperCase();
  let y: number, m: number, d: number;
  let match: RegExpMatchArray | null;
  if ((match = v.match(/^(\d{1,2})[-/. ]+([A-Z]{3,9})[-/., ]+(\d{2}|\d{4})$/))) {
    const month = MONTHS[match[2].slice(0, 4)] ?? MONTHS[match[2].slice(0, 3)];
    if (!month) return null;
    [d, m, y] = [Number(match[1]), month, fullYear(match[3])];
  } else if ((match = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), fullYear(match[3])];
  } else {
    return null;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Splits "1 / 43462" or "AA 12345" into code and number. */
export function splitPlate(value: string | null): { code: string | null; number: string | null } {
  if (!value) return { code: null, number: null };
  const v = toWesternDigits(value).trim().toUpperCase();
  const slash = v.match(/^([A-Z0-9]{1,3})\s*\/\s*(\d{1,6})$/) ?? v.match(/^(\d{1,6})\s*\/\s*([A-Z0-9]{1,3})$/);
  if (slash) {
    // Code is the short part; on some cards the order is number / code.
    return /^\d{4,}$/.test(slash[1]) ? { code: slash[2], number: slash[1] } : { code: slash[1], number: slash[2] };
  }
  const spaced = v.match(/^([A-Z]{1,3})\s+(\d{1,6})$/);
  if (spaced) return { code: spaced[1], number: spaced[2] };
  return { code: null, number: v.replace(/[^0-9]/g, "") || null };
}

/**
 * Cleans a chassis number. VINs never contain I, O or Q, so in a 17-character
 * value those are OCR mistakes for 1 and 0. Shorter chassis numbers (common on
 * Japanese-market imports, e.g. "GRJ200-1234567") are kept as printed.
 */
export function normalizeChassis(value: string | null): { value: string | null; isVin: boolean } {
  if (!value) return { value: null, isVin: false };
  const compact = value.toUpperCase().replace(/[\s-]/g, "");
  if (compact.length === 17) {
    const fixed = compact.replace(/[IO]/g, (c) => (c === "I" ? "1" : "0")).replace(/Q/g, "0");
    return { value: fixed, isVin: /^[A-HJ-NPR-Z0-9]{17}$/.test(fixed) };
  }
  return { value: value.toUpperCase().replace(/\s+/g, ""), isVin: false };
}

const EMIRATES: Record<string, string> = {
  dubai: "Dubai",
  "دبي": "Dubai",
  "abu dhabi": "Abu Dhabi",
  abudhabi: "Abu Dhabi",
  "أبوظبي": "Abu Dhabi",
  "ابوظبي": "Abu Dhabi",
  "أبو ظبي": "Abu Dhabi",
  "ابو ظبي": "Abu Dhabi",
  sharjah: "Sharjah",
  "الشارقة": "Sharjah",
  ajman: "Ajman",
  "عجمان": "Ajman",
  "umm al quwain": "Umm Al Quwain",
  "umm al qaiwain": "Umm Al Quwain",
  "أم القيوين": "Umm Al Quwain",
  "ام القيوين": "Umm Al Quwain",
  "ras al khaimah": "Ras Al Khaimah",
  "رأس الخيمة": "Ras Al Khaimah",
  "راس الخيمة": "Ras Al Khaimah",
  fujairah: "Fujairah",
  "الفجيرة": "Fujairah",
};

export function normalizeEmirate(value: string | null): string | null {
  if (!value) return null;
  const key = value.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
  return EMIRATES[key] ?? value;
}

const INSURANCE_TYPES: Record<string, string> = {
  "ضد الغير": "Third party",
  "طرف ثالث": "Third party",
  "third party": "Third party",
  "tpl": "Third party",
  "شامل": "Comprehensive",
  "تأمين شامل": "Comprehensive",
  "comprehensive": "Comprehensive",
};

export function normalizeInsuranceType(value: string | null): string | null {
  if (!value) return null;
  return INSURANCE_TYPES[value.toLowerCase().trim()] ?? value;
}

/** صنف المركبة is often printed in Arabic only; map the common ones to English. */
const BODY_TYPES: Record<string, string> = {
  "استيشن": "STATION WAGON",
  "ستيشن": "STATION WAGON",
  "ستيشن واجن": "STATION WAGON",
  "صالون": "SALOON",
  "سيدان": "SALOON",
  "بيك اب": "PICK UP",
  "بيكب": "PICK UP",
  "بيك أب": "PICK UP",
  "هاتشباك": "HATCHBACK",
  "كوبيه": "COUPE",
  "كوبي": "COUPE",
  "مكشوفة": "CONVERTIBLE",
  "باص": "BUS",
  "حافلة": "BUS",
  "فان": "VAN",
  "شاحنة": "TRUCK",
  "دراجة نارية": "MOTORCYCLE",
};

export function normalizeBodyType(value: string | null): string | null {
  if (!value) return null;
  return BODY_TYPES[value.replace(/\s+/g, " ").trim()] ?? value.toUpperCase();
}

/**
 * Turns the raw AI answer into clean form data plus warnings for the user.
 * `today` is YYYY-MM-DD (injected so the function is easy to test).
 */
export function normalizeExtraction(
  raw: MulkiyaExtraction,
  today: string = new Date().toISOString().slice(0, 10),
): MulkiyaScanResult {
  const warnings: MulkiyaWarning[] = [];
  const uncertain = new Set<MulkiyaField>(raw.uncertainFields ?? []);

  const data = Object.fromEntries(
    MULKIYA_FIELDS.map((f) => [f, clean(raw[f])]),
  ) as MulkiyaData;

  if (!raw.isMulkiya) {
    warnings.push({
      code: "not_mulkiya",
      message: "The photo does not look like a UAE vehicle registration card (mulkiya).",
    });
  }
  if (raw.isMulkiya && !raw.frontSideFound) {
    warnings.push({ code: "missing_front", message: "The front side of the card was not found." });
  }
  if (raw.isMulkiya && !raw.backSideFound) {
    warnings.push({ code: "missing_back", message: "The back side of the card was not found." });
  }

  // Numbers
  // The card prints the plate as "code / number", e.g. "1 / 43462".
  const plate = splitPlate(data.plateNumber);
  if (plate.code && !data.plateCode) data.plateCode = plate.code;
  data.plateNumber = plate.number;
  data.trafficCodeNumber = digitsOnly(data.trafficCodeNumber) ?? data.trafficCodeNumber;
  data.seats = digitsOnly(data.seats);
  data.emptyWeightKg = digitsOnly(data.emptyWeightKg);
  data.grossWeightKg = digitsOnly(data.grossWeightKg);
  data.plateCode = data.plateCode?.toUpperCase() ?? null;
  data.plateCategory = data.plateCategory?.toUpperCase() ?? null;
  data.insuranceType = normalizeInsuranceType(data.insuranceType);
  data.bodyType = normalizeBodyType(data.bodyType);
  data.plateEmirate = normalizeEmirate(data.plateEmirate);

  // Upper-case the vehicle fields so they match parts catalogues
  for (const f of ["make", "modelName", "engineNumber", "color", "origin"] as const) {
    data[f] = data[f]?.toUpperCase() ?? null;
  }

  // Dates
  for (const f of ["registrationDate", "expiryDate", "insuranceExpiryDate"] as const) {
    const original = data[f];
    const iso = normalizeDate(original);
    if (original && !iso) {
      warnings.push({ field: f, code: "invalid_date", message: `Could not read the date "${original}".` });
      uncertain.add(f);
    }
    data[f] = iso ?? original;
  }

  // Model year
  if (data.modelYear) {
    const year = digitsOnly(data.modelYear);
    const max = Number(today.slice(0, 4)) + 1;
    if (!year || year.length !== 4 || Number(year) < 1950 || Number(year) > max) {
      warnings.push({ field: "modelYear", code: "invalid_year", message: `Model year "${data.modelYear}" looks wrong.` });
      uncertain.add("modelYear");
    } else {
      data.modelYear = year;
    }
  }

  // Chassis / VIN
  const chassis = normalizeChassis(data.chassisNumber);
  data.chassisNumber = chassis.value;
  if (chassis.value && !chassis.isVin) {
    warnings.push({
      field: "chassisNumber",
      code: "invalid_vin",
      message: "The chassis number is not a standard 17-character VIN. Please check it.",
    });
    uncertain.add("chassisNumber");
  }

  // Expiry checks (useful information, not errors)
  if (data.expiryDate && normalizeDate(data.expiryDate) && data.expiryDate < today) {
    warnings.push({ field: "expiryDate", code: "registration_expired", message: "The registration has expired." });
  }
  if (
    data.insuranceExpiryDate &&
    normalizeDate(data.insuranceExpiryDate) &&
    data.insuranceExpiryDate < today
  ) {
    warnings.push({ field: "insuranceExpiryDate", code: "insurance_expired", message: "The insurance has expired." });
  }

  if (raw.notes) {
    warnings.push({ code: "image_quality", message: raw.notes });
  }

  // Only flag uncertain fields that actually have a value; empty ones are obvious.
  const uncertainFields = [...uncertain].filter((f) => data[f] !== null);
  for (const f of uncertainFields) {
    if (!warnings.some((w) => w.field === f)) {
      warnings.push({ field: f, code: "uncertain", message: "Please double check this value." });
    }
  }

  return { data, warnings, uncertainFields };
}
