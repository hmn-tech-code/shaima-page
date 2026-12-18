"use client";

import { useEffect, useRef, useState } from "react";
import { captureFrame, prepareFile } from "@/lib/mulkiya/image";
import { UI, type Lang } from "@/lib/mulkiya/labels";
import styles from "./MulkiyaScanner.module.css";

type Props = {
  lang: Lang;
  title: string;
  onCapture: (photo: Blob) => void;
  extraAction?: React.ReactNode;
};

/**
 * Live camera view with a card-shaped frame. Falls back to the phone's own
 * camera app (file input with capture) when live video is not available,
 * e.g. on plain http or when permission is denied.
 */
export function CameraCapture({ lang, title, onCapture, extraAction }: Props) {
  const t = UI[lang];
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "failed">("starting");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("failed");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 2560 },
            height: { ideal: 1440 },
          },
        });
        if (cancelled) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setStatus("live");
      } catch {
        if (!cancelled) setStatus("failed");
      }
    }

    start();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function handleCapture() {
    const video = videoRef.current;
    const frame = frameRef.current;
    if (!video || !frame) return;
    setBusy(true);
    setError(null);
    try {
      const v = video.getBoundingClientRect();
      const f = frame.getBoundingClientRect();
      const photo = await captureFrame(video, {
        x: (f.left - v.left) / v.width,
        y: (f.top - v.top) / v.height,
        w: f.width / v.width,
        h: f.height / v.height,
      });
      onCapture(photo);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onCapture(await prepareFile(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.step}>
      <h2 className={styles.title}>{title}</h2>

      {status !== "failed" ? (
        <div className={styles.viewfinder}>
          <video ref={videoRef} className={styles.video} playsInline muted autoPlay />
          <div ref={frameRef} className={styles.frame} aria-hidden />
          {status === "starting" && <div className={styles.overlayText}>{t.cameraStarting}</div>}
        </div>
      ) : (
        <div className={styles.notice}>{t.cameraError}</div>
      )}

      <p className={styles.hint}>{t.hint}</p>
      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.actions}>
        {status === "live" && (
          <button type="button" className={styles.primary} onClick={handleCapture} disabled={busy}>
            {t.capture}
          </button>
        )}
        {status === "failed" && (
          <label className={styles.primary}>
            {t.takePhoto}
            <input type="file" accept="image/*" capture="environment" hidden onChange={handleFile} />
          </label>
        )}
        <label className={styles.secondary}>
          {t.upload}
          <input type="file" accept="image/*,application/pdf" hidden onChange={handleFile} />
        </label>
        {extraAction}
      </div>
    </div>
  );
}
