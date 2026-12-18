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

/**
 * Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY or DD.MM.YYYY (UAE cards print
 * day first) and returns YYYY-MM-DD, or null if it is not a real date.
 */
export function normalizeDate(value: string | null): string | null {
  if (!value) return null;
  const v = toWesternDigits(value).trim();
  let y: number, m: number, d: number;
  let match = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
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
  data.plateNumber = digitsOnly(data.plateNumber);
  data.trafficCodeNumber = digitsOnly(data.trafficCodeNumber) ?? data.trafficCodeNumber;
  data.seats = digitsOnly(data.seats);
  data.emptyWeightKg = digitsOnly(data.emptyWeightKg);
  data.grossWeightKg = digitsOnly(data.grossWeightKg);
  data.plateCode = data.plateCode?.toUpperCase() ?? null;
  data.plateEmirate = normalizeEmirate(data.plateEmirate);

  // Upper-case the vehicle fields so they match parts catalogues
  for (const f of ["make", "modelName", "bodyType", "engineNumber"] as const) {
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
