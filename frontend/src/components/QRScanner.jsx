import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ScanLine } from "lucide-react";
import { BrowserMultiFormatReader } from "@zxing/browser";

export default function QRScanner({ onScan, active = true }) {
  const videoRef = useRef(null);
  const callbackRef = useRef(onScan);
  const controlsRef = useRef(null);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { callbackRef.current = onScan; }, [onScan]);

  useEffect(() => {
    if (!active || !videoRef.current) return undefined;
    if (!window.isSecureContext) {
      setError("Camera access requires HTTPS. Open the secure EventSphere website, or use localhost when testing.");
      return undefined;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not support camera access. Try an up-to-date browser or enter the ticket code below.");
      return undefined;
    }
    let cancelled = false;
    setError("");
    const reader = new BrowserMultiFormatReader();
    reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, videoRef.current, (result) => {
      if (result && !cancelled) callbackRef.current?.(result.getText());
    }).then((controls) => {
      if (cancelled) controls?.stop();
      else {
        controlsRef.current = controls;
        setScanning(true);
      }
    }).catch((cameraError) => {
      if (cancelled) return;
      console.error("QR scanner could not start the camera", cameraError);
      if (cameraError.name === "NotAllowedError" || cameraError.name === "SecurityError") {
        setError("Camera permission is blocked. Allow camera access for this site in your browser settings, then try again.");
      } else if (cameraError.name === "NotFoundError") {
        setError("No camera was found. Connect a camera or enter the ticket code below.");
      } else if (cameraError.name === "NotReadableError") {
        setError("The camera may be in use by another app. Close other camera apps and try again.");
      } else {
        setError("Camera access failed. Check this site’s camera permission or enter the ticket code below.");
      }
    });
    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      setScanning(false);
    };
  }, [active, attempt]);

  return (
    <div className="scanner">
      <div className="scanner-viewport">
        <video ref={videoRef} muted playsInline />
        {scanning && <><span className="scan-corner corner-tl" /><span className="scan-corner corner-tr" /><span className="scan-corner corner-bl" /><span className="scan-corner corner-br" /><div className="scan-line" /></>}
        {!scanning && !error && <div className="scanner-placeholder"><Camera size={32} /><span>Starting camera…</span></div>}
        {error && <div className="scanner-placeholder scanner-error"><CameraOff size={32} /><span>{error}</span><button className="button button-outline button-small" onClick={() => setAttempt((value) => value + 1)}>Try camera again</button></div>}
      </div>
      <p className="scanner-hint"><ScanLine size={16} /> Position the attendee’s QR code inside the frame</p>
    </div>
  );
}
