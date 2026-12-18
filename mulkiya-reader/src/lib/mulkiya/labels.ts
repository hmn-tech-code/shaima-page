import type { MulkiyaField, MulkiyaWarning } from "./schema";

export type Lang = "ar" | "en";

export const FIELD_LABELS: Record<MulkiyaField, { ar: string; en: string }> = {
  plateNumber: { ar: "رقم اللوحة", en: "Plate number" },
  plateCode: { ar: "رمز اللوحة", en: "Plate code" },
  plateCategory: { ar: "صنف اللوحة", en: "Plate category" },
  plateEmirate: { ar: "جهة الترخيص", en: "Place of issue" },
  trafficCodeNumber: { ar: "الرمز المروري", en: "T.C. no." },
  ownerNameEn: { ar: "اسم المالك (إنجليزي)", en: "Owner name (English)" },
  ownerNameAr: { ar: "اسم المالك (عربي)", en: "Owner name (Arabic)" },
  nationality: { ar: "الجنسية", en: "Nationality" },
  registrationDate: { ar: "تاريخ الترخيص", en: "Registration date" },
  expiryDate: { ar: "انتهاء الترخيص", en: "Expiry date" },
  insuranceExpiryDate: { ar: "انتهاء التأمين", en: "Insurance expiry" },
  insuranceCompany: { ar: "مؤمنة لدى", en: "Insurance company" },
  insurancePolicyNumber: { ar: "رقم الوثيقة", en: "Policy number" },
  insuranceType: { ar: "نوع التأمين", en: "Insurance type" },
  mortgagedBy: { ar: "جهة الرهن", en: "Mortgaged by" },
  remarks: { ar: "ملاحظات", en: "Remarks" },
  make: { ar: "الشركة المصنعة", en: "Make" },
  modelName: { ar: "الطراز (الموديل)", en: "Model" },
  modelYear: { ar: "سنة الصنع", en: "Model year" },
  bodyType: { ar: "صنف المركبة", en: "Body type" },
  color: { ar: "لون المركبة", en: "Colour" },
  chassisNumber: { ar: "رقم القاعدة / الشاصي (VIN)", en: "Chassis no. (VIN)" },
  engineNumber: { ar: "رقم المحرك", en: "Engine no." },
  origin: { ar: "بلد الصنع", en: "Origin" },
  seats: { ar: "عدد الركاب", en: "Passengers" },
  emptyWeightKg: { ar: "الوزن فارغة (كغ)", en: "Empty weight (kg)" },
  grossWeightKg: { ar: "الوزن الإجمالي (كغ)", en: "Gross weight (kg)" },
};

export const FIELD_GROUPS: { title: { ar: string; en: string }; fields: MulkiyaField[] }[] = [
  {
    title: { ar: "المركبة", en: "Vehicle" },
    fields: ["make", "modelName", "modelYear", "bodyType", "color", "chassisNumber", "engineNumber", "origin", "seats", "emptyWeightKg", "grossWeightKg"],
  },
  {
    title: { ar: "اللوحة والتسجيل", en: "Plate & registration" },
    fields: ["plateNumber", "plateCode", "plateCategory", "plateEmirate", "trafficCodeNumber", "registrationDate", "expiryDate", "remarks"],
  },
  {
    title: { ar: "المالك", en: "Owner" },
    fields: ["ownerNameAr", "ownerNameEn", "nationality"],
  },
  {
    title: { ar: "التأمين", en: "Insurance" },
    fields: ["insuranceCompany", "insuranceType", "insurancePolicyNumber", "insuranceExpiryDate", "mortgagedBy"],
  },
];

export const DATE_FIELDS = new Set<MulkiyaField>(["registrationDate", "expiryDate", "insuranceExpiryDate"]);
export const LTR_FIELDS = new Set<MulkiyaField>([
  "plateNumber", "plateCode", "trafficCodeNumber", "chassisNumber", "engineNumber",
  "insurancePolicyNumber", "modelYear", "seats", "emptyWeightKg", "grossWeightKg", "ownerNameEn",
]);

export const WARNING_TEXT: Partial<Record<MulkiyaWarning["code"], string>> = {
  not_mulkiya: "الصورة لا تبدو ملكية مركبة إماراتية.",
  missing_front: "لم يتم العثور على الوجه الأمامي للبطاقة.",
  missing_back: "لم يتم العثور على الوجه الخلفي للبطاقة.",
  uncertain: "يرجى التأكد من هذه القيمة.",
  invalid_vin: "رقم الشاصي ليس رقم VIN قياسي من 17 خانة، يرجى التأكد منه.",
  invalid_date: "تعذرت قراءة التاريخ.",
  invalid_year: "سنة الصنع تبدو غير صحيحة.",
  registration_expired: "انتهت صلاحية تسجيل المركبة.",
  insurance_expired: "انتهت صلاحية التأمين.",
};

export const UI = {
  ar: {
    front: "الوجه الأمامي",
    back: "الوجه الخلفي",
    stepFront: "صوّر الوجه الأمامي للملكية",
    stepBack: "اقلب البطاقة وصوّر الوجه الخلفي",
    hint: "ضع البطاقة داخل الإطار، على سطح داكن، وتجنب انعكاس الضوء. أو ارفع ملف الملكية PDF من تطبيق وزارة الداخلية.",
    capture: "التقاط",
    upload: "رفع صورة أو ملف PDF",
    takePhoto: "التقاط صورة",
    retake: "إعادة",
    usePhoto: "استخدام الصورة",
    skipBack: "تخطي الوجه الخلفي",
    reading: "جاري قراءة البطاقة…",
    readingHint: "قد يستغرق ذلك بضع ثوانٍ",
    review: "راجع البيانات",
    reviewHint: "تأكد من البيانات قبل الحفظ. الحقول المظللة تحتاج مراجعة.",
    check: "تحقق",
    confirm: "تأكيد وحفظ",
    scanAgain: "مسح من جديد",
    tryAgain: "حاول مرة أخرى",
    cameraStarting: "جاري تشغيل الكاميرا…",
    cameraError: "تعذر تشغيل الكاميرا. يمكنك التقاط صورة أو رفعها بدلاً من ذلك.",
    cancel: "إلغاء",
    error: "حدث خطأ",
  },
  en: {
    front: "Front",
    back: "Back",
    stepFront: "Photograph the front of the mulkiya",
    stepBack: "Turn the card over and photograph the back",
    hint: "Fit the card inside the frame, on a dark surface, avoiding glare. Or upload the registration PDF from the MOI app.",
    capture: "Capture",
    upload: "Upload a photo or PDF",
    takePhoto: "Take photo",
    retake: "Retake",
    usePhoto: "Use photo",
    skipBack: "Skip back side",
    reading: "Reading the card…",
    readingHint: "This can take a few seconds",
    review: "Check the details",
    reviewHint: "Check the details before saving. Highlighted fields need a second look.",
    check: "Check",
    confirm: "Confirm and save",
    scanAgain: "Scan again",
    tryAgain: "Try again",
    cameraStarting: "Starting camera…",
    cameraError: "The camera could not start. You can take or upload a photo instead.",
    cancel: "Cancel",
    error: "Something went wrong",
  },
} satisfies Record<Lang, Record<string, string>>;
