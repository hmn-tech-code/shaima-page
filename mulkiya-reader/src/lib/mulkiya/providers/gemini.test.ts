import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Fakes the network so we can see exactly what is sent to Gemini and check
 * that a typical answer comes back as clean form data. No API key needed.
 */
describe("Gemini provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("sends the photos with the JSON schema and parses the answer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("MULKIYA_PROVIDER", "");
    vi.stubEnv("MULKIYA_MOCK", "");

    const answer = {
      isMulkiya: true,
      frontSideFound: true,
      backSideFound: true,
      plateNumber: "1 / 12345",
      plateEmirate: "SHARJAH",
      expiryDate: "07-OCT-27",
      bodyType: "استيشن",
      make: "AUDI",
      modelName: "Q 8",
      chassisNumber: "WA1ZZZF18KD000000",
      uncertainFields: ["engineNumber", "notAField"],
      notes: null,
      // other fields left out on purpose: they must become null
    };
    const calls: { url: string; body: any }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input instanceof Request ? input.url : input), body: JSON.parse(String(init?.body)) });
        return new Response(
          JSON.stringify({
            candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(answer) }] }, finishReason: "STOP" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );

    const { extractMulkiya } = await import("../extract");
    const result = await extractMulkiya([
      { base64: "AAAA", mediaType: "image/jpeg" },
      { base64: "BBBB", mediaType: "image/jpeg" },
    ]);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("gemini-3.8-flash:generateContent");
    const body = calls[0].body;
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema.properties.chassisNumber).toBeDefined();
    expect(body.generationConfig.responseJsonSchema.$schema).toBeUndefined();
    expect(body.systemInstruction.parts[0].text).toContain("Chassis No.");
    const images = body.contents[0].parts.filter((p: any) => p.inlineData);
    expect(images.map((p: any) => p.inlineData.data)).toEqual(["AAAA", "BBBB"]);

    expect(result.data).toMatchObject({
      plateCode: "1",
      plateNumber: "12345",
      plateEmirate: "Sharjah",
      expiryDate: "2027-10-07",
      bodyType: "STATION WAGON",
      make: "AUDI",
      engineNumber: null,
    });
    expect(result.uncertainFields).toEqual([]); // engineNumber is empty, unknown name dropped
  });

  it("turns the free-tier rate limit into a friendly 429", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("MULKIYA_MOCK", "");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { code: 429, message: "quota", status: "RESOURCE_EXHAUSTED" } }), { status: 429 })),
    );
    const { extractMulkiya } = await import("../extract");
    await expect(extractMulkiya([{ base64: "AAAA", mediaType: "image/jpeg" }])).rejects.toMatchObject({ status: 429 });
  });
});
