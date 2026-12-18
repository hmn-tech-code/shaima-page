"use client";

import { useEffect, useMemo, useState } from "react";
import { CameraCapture } from "./CameraCapture";
import {
  MULKIYA_FIELDS,
  type MulkiyaData,
  type MulkiyaField,
  type MulkiyaScanResult,
  type MulkiyaWarning,
} from "@/lib/mulkiya/schema";
import {
  DATE_FIELDS,
  FIELD_GROUPS,
  FIELD_LABELS,
  LTR_FIELDS,
  UI,
  WARNING_TEXT,
  type Lang,
} from "@/lib/mulkiya/labels";
import styles from "./MulkiyaScanner.module.css";

export type MulkiyaScannerProps = {
  /** Interface language. Arabic switches the layout to right-to-left. */
  lang?: Lang;
  /** API route that reads the card. */
  endpoint?: string;
  /** Only show these fields in the review form (all fields are still returned). */
  fields?: MulkiyaField[];
  /** Called with the checked data when the user presses Confirm. `front` is the PDF if one was uploaded. */
  onComplete: (data: MulkiyaData, photos: { front: Blob; back: Blob | null }) => void;
  onCancel?: () => void;
};

type Step =
  | { name: "front" }
  | { name: "previewFront"; photo: Blob }
  | { name: "back" }
  | { name: "previewBack"; photo: Blob }
  | { name: "reading" }
  | { name: "review"; result: MulkiyaScanResult }
  | { name: "error"; message: string };

/**
 * Full mulkiya flow: photograph front, photograph back, AI reads the card,
 * user checks and corrects the details, then onComplete() receives them.
 *
 * <MulkiyaScanner lang="ar" onComplete={(data) => setForm(data)} />
 */
export function MulkiyaScanner({
  lang = "ar",
  endpoint = "/api/mulkiya/scan",
  fields,
  onComplete,
  onCancel,
}: MulkiyaScannerProps) {
  const t = UI[lang];
  const [step, setStep] = useState<Step>({ name: "front" });
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);

  async function read(frontPhoto: Blob, backPhoto: Blob | null) {
    setStep({ name: "reading" });
    const body = new FormData();
    const name = (b: Blob, side: string) => `${side}.${b.type === "application/pdf" ? "pdf" : "jpg"}`;
    body.append("front", frontPhoto, name(frontPhoto, "front"));
    if (backPhoto) body.append("back", backPhoto, name(backPhoto, "back"));
    try {
      const res = await fetch(endpoint, { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? `${t.error} (${res.status})`);
      setStep({ name: "review", result: json as MulkiyaScanResult });
    } catch (e) {
      setStep({ name: "error", message: e instanceof Error ? e.message : t.error });
    }
  }

  function restart() {
    setFront(null);
    setBack(null);
    setStep({ name: "front" });
  }

  return (
    <div className={styles.root} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <Progress lang={lang} step={step.name} />

      {step.name === "front" && (
        <CameraCapture
          key="front"
          lang={lang}
          title={t.stepFront}
          onCapture={(photo) => {
            // The MOI PDF already holds both sides: read it straight away.
            if (photo.type === "application/pdf") {
              setFront(photo);
              read(photo, null);
            } else {
              setStep({ name: "previewFront", photo });
            }
          }}
          extraAction={
            onCancel && (
              <button type="button" className={styles.ghost} onClick={onCancel}>
                {t.cancel}
              </button>
            )
          }
        />
      )}

      {step.name === "previewFront" && (
        <PhotoPreview
          lang={lang}
          title={t.front}
          photo={step.photo}
          onRetake={() => setStep({ name: "front" })}
          onUse={() => {
            setFront(step.photo);
            setStep({ name: "back" });
          }}
        />
      )}

      {step.name === "back" && (
        <CameraCapture
          key="back"
          lang={lang}
          title={t.stepBack}
          onCapture={(photo) => {
            if (photo.type === "application/pdf") {
              setFront(photo);
              read(photo, null);
            } else {
              setStep({ name: "previewBack", photo });
            }
          }}
          extraAction={
            <button type="button" className={styles.ghost} onClick={() => front && read(front, null)}>
              {t.skipBack}
            </button>
          }
        />
      )}

      {step.name === "previewBack" && (
        <PhotoPreview
          lang={lang}
          title={t.back}
          photo={step.photo}
          onRetake={() => setStep({ name: "back" })}
          onUse={() => {
            setBack(step.photo);
            if (front) read(front, step.photo);
          }}
        />
      )}

      {step.name === "reading" && (
        <div className={styles.center}>
          <div className={styles.spinner} aria-hidden />
          <p className={styles.title}>{t.reading}</p>
          <p className={styles.hint}>{t.readingHint}</p>
        </div>
      )}

      {step.name === "error" && (
        <div className={styles.center}>
          <p className={styles.error}>{step.message}</p>
          <div className={styles.actions}>
            {front && (
              <button type="button" className={styles.primary} onClick={() => read(front, back)}>
                {t.tryAgain}
              </button>
            )}
            <button type="button" className={styles.secondary} onClick={restart}>
              {t.scanAgain}
            </button>
          </div>
        </div>
      )}

      {step.name === "review" && (
        <ReviewForm
          lang={lang}
          result={step.result}
          fields={fields}
          onConfirm={(data) => front && onComplete(data, { front, back })}
          onRestart={restart}
        />
      )}
    </div>
  );
}

function Progress({ lang, step }: { lang: Lang; step: Step["name"] }) {
  const t = UI[lang];
  const index = step === "front" || step === "previewFront" ? 0 : step === "back" || step === "previewBack" ? 1 : 2;
  const labels = [t.front, t.back, t.review];
  return (
    <ol className={styles.progress}>
      {labels.map((label, i) => (
        <li key={label} className={i <= index ? styles.progressActive : undefined}>
          <span>{i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

function PhotoPreview({
  lang,
  title,
  photo,
  onRetake,
  onUse,
}: {
  lang: Lang;
  title: string;
  photo: Blob;
  onRetake: () => void;
  onUse: () => void;
}) {
  const t = UI[lang];
  const url = useMemo(() => URL.createObjectURL(photo), [photo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className={styles.step}>
      <h2 className={styles.title}>{title}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={title} className={styles.preview} />
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={onUse}>
          {t.usePhoto}
        </button>
        <button type="button" className={styles.secondary} onClick={onRetake}>
          {t.retake}
        </button>
      </div>
    </div>
  );
}

function ReviewForm({
  lang,
  result,
  fields,
  onConfirm,
  onRestart,
}: {
  lang: Lang;
  result: MulkiyaScanResult;
  fields?: MulkiyaField[];
  onConfirm: (data: MulkiyaData) => void;
  onRestart: () => void;
}) {
  const t = UI[lang];
  const [data, setData] = useState<MulkiyaData>(result.data);
  const uncertain = new Set(result.uncertainFields);
  const visible = new Set(fields ?? MULKIYA_FIELDS);

  // Field-level warnings are shown next to the field; the rest go on top.
  const generalWarnings = result.warnings.filter((w) => !w.field || !visible.has(w.field));
  const fieldWarning = (f: MulkiyaField) => result.warnings.find((w) => w.field === f);
  const warningText = (w: MulkiyaWarning) =>
    lang === "ar" && w.code !== "image_quality" ? (WARNING_TEXT[w.code] ?? w.message) : w.message;

  return (
    <form
      className={styles.step}
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm(data);
      }}
    >
      <h2 className={styles.title}>{t.review}</h2>
      <p className={styles.hint}>{t.reviewHint}</p>

      {generalWarnings.length > 0 && (
        <ul className={styles.warnings}>
          {generalWarnings.map((w, i) => (
            <li key={i}>{warningText(w)}</li>
          ))}
        </ul>
      )}

      {FIELD_GROUPS.map((group) => {
        const groupFields = group.fields.filter((f) => visible.has(f));
        if (groupFields.length === 0) return null;
        return (
          <fieldset key={group.title.en} className={styles.group}>
            <legend>{group.title[lang]}</legend>
            {groupFields.map((f) => {
              const warning = fieldWarning(f);
              const isDate = DATE_FIELDS.has(f) && (!data[f] || /^\d{4}-\d{2}-\d{2}$/.test(data[f]!));
              return (
                <label key={f} className={`${styles.field} ${uncertain.has(f) ? styles.uncertain : ""}`}>
                  <span className={styles.label}>
                    {FIELD_LABELS[f][lang]}
                    {uncertain.has(f) && <em className={styles.badge}>{t.check}</em>}
                  </span>
                  <input
                    name={f}
                    type={isDate ? "date" : "text"}
                    dir={LTR_FIELDS.has(f) || isDate ? "ltr" : "auto"}
                    inputMode={f === "plateNumber" || f === "modelYear" || f === "seats" ? "numeric" : undefined}
                    autoCapitalize={f === "chassisNumber" || f === "engineNumber" ? "characters" : undefined}
                    value={data[f] ?? ""}
                    onChange={(e) => setData((d) => ({ ...d, [f]: e.target.value.trim() === "" ? null : e.target.value }))}
                  />
                  {warning && warning.code !== "uncertain" && <small className={styles.fieldWarning}>{warningText(warning)}</small>}
                </label>
              );
            })}
          </fieldset>
        );
      })}

      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>
          {t.confirm}
        </button>
        <button type="button" className={styles.secondary} onClick={onRestart}>
          {t.scanAgain}
        </button>
      </div>
    </form>
  );
}
