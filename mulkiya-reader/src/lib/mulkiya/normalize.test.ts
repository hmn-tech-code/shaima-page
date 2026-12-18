import { describe, expect, it } from "vitest";
import {
  normalizeBodyType,
  normalizeChassis,
  normalizeDate,
  normalizeEmirate,
  normalizeExtraction,
  normalizeInsuranceType,
  splitPlate,
  toWesternDigits,
} from "./normalize";
import { MULKIYA_FIELDS, type MulkiyaExtraction } from "./schema";

function raw(overrides: Partial<MulkiyaExtraction> = {}): MulkiyaExtraction {
  const base = Object.fromEntries(MULKIYA_FIELDS.map((f) => [f, null])) as Record<string, null>;
  return {
    ...base,
    isMulkiya: true,
    frontSideFound: true,
    backSideFound: true,
    uncertainFields: [],
    notes: null,
    ...overrides,
  } as MulkiyaExtraction;
}

describe("toWesternDigits", () => {
  it("converts Arabic-Indic digits", () => {
    expect(toWesternDigits("١٢٣٤٥")).toBe("12345");
    expect(toWesternDigits("۲۰۲۴")).toBe("2024");
  });
});

describe("normalizeDate", () => {
  it("reads day-first UAE dates", () => {
    expect(normalizeDate("14/03/2025")).toBe("2025-03-14");
    expect(normalizeDate("1-2-2026")).toBe("2026-02-01");
    expect(normalizeDate("١٤/٠٣/٢٠٢٥")).toBe("2025-03-14");
  });
  it("reads the MOI card format DD-MMM-YY", () => {
    expect(normalizeDate("07-OCT-27")).toBe("2027-10-07");
    expect(normalizeDate("20-FEB-22")).toBe("2022-02-20");
    expect(normalizeDate("7 Oct 2027")).toBe("2027-10-07");
    expect(normalizeDate("01-JAN-99")).toBe("1999-01-01");
    expect(normalizeDate("30-FEB-27")).toBeNull();
    expect(normalizeDate("07-XYZ-27")).toBeNull();
  });
  it("keeps ISO dates", () => {
    expect(normalizeDate("2025-03-14")).toBe("2025-03-14");
  });
  it("rejects impossible dates", () => {
    expect(normalizeDate("31/02/2025")).toBeNull();
    expect(normalizeDate("hello")).toBeNull();
  });
});

describe("normalizeChassis", () => {
  it("fixes O/I/Q in a 17 character VIN", () => {
    expect(normalizeChassis("JTMHV01JON4O12345")).toEqual({ value: "JTMHV01J0N4012345", isVin: true });
    expect(normalizeChassis("jtm hv01j-0n4012345")).toEqual({ value: "JTMHV01J0N4012345", isVin: true });
  });
  it("keeps short Japanese chassis numbers but flags them", () => {
    expect(normalizeChassis("GRJ200-1234567")).toEqual({ value: "GRJ200-1234567", isVin: false });
  });
});

describe("splitPlate", () => {
  it("splits code / number as printed on the card", () => {
    expect(splitPlate("1 / 43462")).toEqual({ code: "1", number: "43462" });
    expect(splitPlate("AA/12345")).toEqual({ code: "AA", number: "12345" });
    expect(splitPlate("12345 / 15")).toEqual({ code: "15", number: "12345" });
    expect(splitPlate("B 7788")).toEqual({ code: "B", number: "7788" });
    expect(splitPlate("43462")).toEqual({ code: null, number: "43462" });
  });
});

describe("Arabic-only values", () => {
  it("maps body and insurance types to English", () => {
    expect(normalizeBodyType("استيشن")).toBe("STATION WAGON");
    expect(normalizeBodyType("صالون")).toBe("SALOON");
    expect(normalizeBodyType("Sedan X")).toBe("SEDAN X");
    expect(normalizeInsuranceType("ضد الغير")).toBe("Third party");
    expect(normalizeInsuranceType("شامل")).toBe("Comprehensive");
  });
});

describe("normalizeEmirate", () => {
  it("maps Arabic and spelling variants", () => {
    expect(normalizeEmirate("دبي")).toBe("Dubai");
    expect(normalizeEmirate("ABU DHABI")).toBe("Abu Dhabi");
    expect(normalizeEmirate("Ras-Al-Khaimah")).toBe("Ras Al Khaimah");
  });
});

describe("normalizeExtraction", () => {
  const today = "2026-12-18";

  it("cleans a typical card", () => {
    const result = normalizeExtraction(
      raw({
        plateNumber: "١٢٣٤٥",
        plateCode: "a",
        plateEmirate: "دبي",
        make: "Toyota",
        modelName: "Land Cruiser",
        modelYear: "2022",
        expiryDate: "13/03/2027",
        insuranceExpiryDate: "2027-03-13",
        chassisNumber: "JTMHV01J0N4012345",
        emptyWeightKg: "2,585 KG",
        seats: "8",
      }),
      today,
    );
    expect(result.data).toMatchObject({
      plateNumber: "12345",
      plateCode: "A",
      plateEmirate: "Dubai",
      make: "TOYOTA",
      modelName: "LAND CRUISER",
      expiryDate: "2027-03-13",
      emptyWeightKg: "2585",
    });
    expect(result.warnings).toEqual([]);
    expect(result.uncertainFields).toEqual([]);
  });

  it("cleans values copied as printed from a current MOI card", () => {
    // Same layout and formats as the MOI sample card; values are made up.
    const result = normalizeExtraction(
      raw({
        plateNumber: "1 / 12345",
        plateCategory: "PRIVATE",
        plateEmirate: "SHARJAH",
        trafficCodeNumber: "1000000001",
        nationality: "ALGERIAN",
        registrationDate: "20-FEB-22",
        expiryDate: "07-OCT-27",
        insuranceExpiryDate: "07-NOV-27",
        insuranceCompany: "شركه التامين للتجربة",
        insuranceType: "ضد الغير",
        mortgagedBy: "بنك للتجربة",
        make: "AUDI",
        modelName: "Q 8",
        modelYear: "2019",
        bodyType: "استيشن",
        color: "WHITE",
        origin: "SLOVAKIA",
        seats: "5",
        grossWeightKg: "2750",
        emptyWeightKg: "2200",
        engineNumber: "DCB000000",
        chassisNumber: "WA1ZZZF18KD000000",
      }),
      today,
    );
    expect(result.data).toMatchObject({
      plateCode: "1",
      plateNumber: "12345",
      plateCategory: "PRIVATE",
      plateEmirate: "Sharjah",
      registrationDate: "2022-02-20",
      expiryDate: "2027-10-07",
      insuranceExpiryDate: "2027-11-07",
      insuranceType: "Third party",
      insuranceCompany: "شركه التامين للتجربة",
      bodyType: "STATION WAGON",
      make: "AUDI",
      modelName: "Q 8",
      chassisNumber: "WA1ZZZF18KD000000",
    });
    expect(result.warnings).toEqual([]);
  });

  it("warns about expired registration and insurance", () => {
    const result = normalizeExtraction(raw({ expiryDate: "2025-01-01", insuranceExpiryDate: "01/01/2025" }), today);
    const codes = result.warnings.map((w) => w.code);
    expect(codes).toContain("registration_expired");
    expect(codes).toContain("insurance_expired");
  });

  it("flags bad years, bad VINs and unreadable dates as uncertain", () => {
    const result = normalizeExtraction(
      raw({ modelYear: "3022", chassisNumber: "ABC123", registrationDate: "32/13/2020" }),
      today,
    );
    expect(result.uncertainFields).toEqual(expect.arrayContaining(["modelYear", "chassisNumber", "registrationDate"]));
  });

  it("passes on uncertain fields from the AI only when they have a value", () => {
    const result = normalizeExtraction(
      raw({ engineNumber: "1vd123", uncertainFields: ["engineNumber", "color"] }),
      today,
    );
    expect(result.uncertainFields).toEqual(["engineNumber"]);
    expect(result.data.engineNumber).toBe("1VD123");
  });

  it("reports a photo that is not a mulkiya", () => {
    const result = normalizeExtraction(raw({ isMulkiya: false }), today);
    expect(result.warnings[0].code).toBe("not_mulkiya");
  });

  it("treats placeholder text as empty", () => {
    const result = normalizeExtraction(raw({ mortgagedBy: "N/A", color: "  " }), today);
    expect(result.data.mortgagedBy).toBeNull();
    expect(result.data.color).toBeNull();
  });
});
