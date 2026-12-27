"use client";

import { useEffect, useRef, useState } from "react";
import { packProgress, ProgressCollector } from "@/game/progress";
import { cameraScanSupported, detectQrInVideo, drawQr } from "@/game/qr";
import type { SaveBlob } from "@/game/types";

type Mode = "export" | "load";

export function ProgressPanel({
  save,
  allowExport,
  onClose,
  onRestore,
}: {
  save: SaveBlob | null;
  allowExport: boolean;
  onClose: () => void;
  onRestore: (save: SaveBlob) => void;
}) {
  const [mode, setMode] = useState<Mode>(allowExport ? "export" : "load");
  const [parts, setParts] = useState<string[]>([]);
  const [exportText, setExportText] = useState("");
  const [partIndex, setPartIndex] = useState(0);
  const [exportError, setExportError] = useState("");
  const [paste, setPaste] = useState("");
  const [loadMessage, setLoadMessage] = useState("Paste the exported text, or scan each QR part.");
  const [scanning, setScanning] = useState(false);
  const [cameraNote, setCameraNote] = useState("");
  const qrRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement>(null);
  const collectorRef = useRef(new ProgressCollector());
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimer = useRef(0);
  const snapshot = useRef(save);

  useEffect(() => {
    snapshot.current = save;
  }, [save]);

  useEffect(() => {
    if (!allowExport || !snapshot.current) return;
    let cancelled = false;
    packProgress(structuredClone(snapshot.current)).then((packed) => {
      if (cancelled) return;
      setParts(packed.parts);
      setExportText(packed.text);
      setPartIndex(0);
      setExportError("");
    }).catch(() => {
      if (!cancelled) setExportError("Could not pack this adventure for export.");
    });
    return () => {
      cancelled = true;
    };
  }, [allowExport]);

  useEffect(() => {
    const canvas = qrRef.current;
    const text = parts[partIndex];
    if (!canvas || !text) return;
    drawQr(canvas, text);
  }, [parts, partIndex, mode]);

  function stopScan() {
    window.clearTimeout(scanTimer.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }

  useEffect(() => () => stopScan(), []);

  async function restoreIfReady() {
    const restored = await collectorRef.current.finish();
    if (!restored) {
      setLoadMessage("The collected parts did not rebuild a saved adventure.");
      return;
    }
    onRestore(restored);
  }

  async function takeText(raw: string) {
    const added = collectorRef.current.add(raw);
    setLoadMessage(added.message);
    if (added.complete) await restoreIfReady();
  }

  async function startScan() {
    if (!cameraScanSupported()) {
      setCameraNote("Camera scan is not available in this browser. Paste the exported text instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.srcObject = stream;
      await video.play();
      setScanning(true);
      setCameraNote("Point the camera at one QR part at a time.");
      const tick = async () => {
        const canvas = scanCanvasRef.current;
        if (!videoRef.current || !canvas || !streamRef.current) return;
        const value = await detectQrInVideo(videoRef.current, canvas);
        if (value) {
          const before = collectorRef.current.received;
          await takeText(value);
          if (collectorRef.current.received !== before) {
            setCameraNote(`Read part ${collectorRef.current.received} of ${collectorRef.current.total || "?"}.`);
          }
        }
        scanTimer.current = window.setTimeout(() => {
          void tick();
        }, 280);
      };
      void tick();
    } catch {
      setCameraNote("Camera scan is not available in this browser. Paste the exported text instead.");
      stopScan();
    }
  }

  const total = parts.length;
  const current = parts[partIndex] ?? "";
  const hero = snapshot.current?.hero;

  return (
    <section className="progress-screen" data-progress-screen={mode} role="dialog" aria-label="Progress">
      <div className="progress-card game-frame">
        <div className="progress-head">
          <strong>Progress</strong>
          <button type="button" className="progress-close" aria-label="Close progress" data-progress-close="yes" onClick={() => { stopScan(); onClose(); }}>
            Close
          </button>
        </div>
        {allowExport ? (
          <div className="progress-tabs">
            <button type="button" className={mode === "export" ? "active" : ""} data-progress-mode="export" onClick={() => { stopScan(); setMode("export"); }}>
              Export QR
            </button>
            <button type="button" className={mode === "load" ? "active" : ""} data-progress-mode="load" onClick={() => setMode("load")}>
              Load progress
            </button>
          </div>
        ) : null}

        {mode === "export" && allowExport ? (
          <div className="progress-export" data-progress-export="yes" data-progress-part={total ? partIndex + 1 : 0} data-progress-total={total} data-progress-export-text={exportText}>
            {hero ? (
              <p className="progress-summary" data-progress-hero={hero.name} data-progress-level={hero.level} data-progress-gold={hero.gold} data-progress-xp={hero.xp} data-progress-x={hero.x} data-progress-y={hero.y}>
                {hero.name} · Lv {hero.level} · {hero.gold} gold
                <br />
                Position {hero.x.toFixed(2)}, {hero.y.toFixed(2)}
              </p>
            ) : null}
            {exportError ? <p>{exportError}</p> : null}
            {total > 0 ? (
              <>
                <p className="progress-part-label" data-progress-part-label="yes">
                  Part {partIndex + 1} of {total}
                </p>
                <canvas ref={qrRef} className="progress-qr" data-progress-qr="yes" aria-label={`Progress QR part ${partIndex + 1} of ${total}`} />
                <p className="muted">
                  {total === 1
                    ? "This QR holds the full save. Scan it later to restore the hero, position, inventory, and quests."
                    : "The save is split across a short sequence. Show each part in order."}
                </p>
                <div className="progress-nav">
                  <button type="button" data-progress-prev="yes" disabled={partIndex <= 0} onClick={() => setPartIndex((value) => Math.max(0, value - 1))}>
                    Previous part
                  </button>
                  <button type="button" data-progress-next="yes" disabled={partIndex >= total - 1} onClick={() => setPartIndex((value) => Math.min(total - 1, value + 1))}>
                    Next part
                  </button>
                </div>
                <label>
                  Export text
                  <textarea className="progress-text" readOnly value={exportText} data-progress-text="yes" />
                </label>
                <button
                  type="button"
                  data-progress-copy="yes"
                  onClick={() => {
                    void navigator.clipboard?.writeText(exportText);
                  }}
                >
                  Copy export text
                </button>
              </>
            ) : (
              <p>Packing the current adventure…</p>
            )}
            <textarea className="progress-hidden" readOnly value={current} aria-hidden="true" tabIndex={-1} />
          </div>
        ) : (
          <div className="progress-load" data-progress-load="yes">
            <p className="muted">Restore a hero from a progress QR or from the exported text.</p>
            <video ref={videoRef} className={`progress-video${scanning ? " live" : ""}`} playsInline muted data-progress-video={scanning ? "yes" : "no"} />
            <canvas ref={scanCanvasRef} className="progress-hidden" />
            <div className="progress-nav">
              <button type="button" data-progress-scan="yes" onClick={() => { void startScan(); }} disabled={scanning}>
                Scan with camera
              </button>
              <button type="button" data-progress-scan-stop="yes" onClick={stopScan} disabled={!scanning}>
                Stop camera
              </button>
            </div>
            {cameraNote ? <p className="muted" data-progress-camera-note="yes">{cameraNote}</p> : null}
            <label>
              Paste exported text
              <textarea
                className="progress-text"
                value={paste}
                data-progress-paste="yes"
                onChange={(event) => setPaste(event.target.value)}
                placeholder="Paste one QR part, or the full export text."
              />
            </label>
            <button
              type="button"
              data-progress-restore="yes"
              onClick={() => {
                void takeText(paste);
              }}
            >
              Restore progress
            </button>
            <p className="progress-load-status" data-progress-load-status="yes">{loadMessage}</p>
          </div>
        )}
      </div>
    </section>
  );
}
