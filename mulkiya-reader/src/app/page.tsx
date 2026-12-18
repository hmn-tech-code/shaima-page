"use client";

import { useState } from "react";
import { MulkiyaScanner } from "@/components/mulkiya/MulkiyaScanner";
import type { MulkiyaData } from "@/lib/mulkiya/schema";
import type { Lang } from "@/lib/mulkiya/labels";

/** Demo page: scan a card and show the JSON your app would save. */
export default function Page() {
  const [lang, setLang] = useState<Lang>("ar");
  const [saved, setSaved] = useState<MulkiyaData | null>(null);
  const [run, setRun] = useState(0);

  return (
    <main style={{ padding: "8px 0 40px" }}>
      <div style={{ display: "flex", justifyContent: "center", gap: 8, padding: 8 }}>
        <button onClick={() => setLang("ar")} disabled={lang === "ar"}>عربي</button>
        <button onClick={() => setLang("en")} disabled={lang === "en"}>English</button>
      </div>

      {saved ? (
        <div style={{ maxWidth: 560, margin: "0 auto", padding: 16 }}>
          <h2>Saved data</h2>
          <pre dir="ltr" style={{ whiteSpace: "pre-wrap", background: "#f3f4f6", padding: 12, borderRadius: 12 }}>
            {JSON.stringify(saved, null, 2)}
          </pre>
          <button onClick={() => { setSaved(null); setRun((r) => r + 1); }}>Scan another card</button>
        </div>
      ) : (
        <MulkiyaScanner key={run} lang={lang} onComplete={(data) => setSaved(data)} />
      )}
    </main>
  );
}
