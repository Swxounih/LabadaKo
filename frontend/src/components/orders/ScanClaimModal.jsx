import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/library';
import { CircleAlert } from 'lucide-react';
import { Button, Drawer } from '../ui';

const CLAIM_PATTERN = /LS-\d{8}-\d{4}/i;

/** Extract a claim number from raw QR text or a /track?c=… URL. */
function parseClaimNo(text) {
  const match = String(text || '').match(CLAIM_PATTERN);
  return match ? match[0].toUpperCase() : null;
}

/**
 * ScanClaimModal — camera (or uploaded image) QR scan of a claim stub.
 * Mount only while open so each opening starts a fresh reader/camera session.
 * Camera requires a secure context (localhost or HTTPS).
 */
export function ScanClaimModal({ open, onClose, onScan }) {
  const videoRef = useRef(null);
  const readerRef = useRef(null);
  const controlsRef = useRef(null);
  const fileRef = useRef(null);
  const [error, setError] = useState(null);

  const handleText = useCallback(
    (text) => {
      const claim = parseClaimNo(text);
      if (claim) {
        onScan(claim);
      } else {
        setError("That QR isn't a LabadaKo claim stub — keep scanning.");
      }
    },
    [onScan]
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const reader = new BrowserQRCodeReader();
    readerRef.current = reader;

    (async () => {
      try {
        const controls = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (result && !cancelled) handleText(result.getText());
          }
        );
        controlsRef.current = controls;
      } catch {
        if (!cancelled) {
          setError(
            'Camera unavailable or permission denied. Allow camera access, upload a QR image, or type the claim number in the search box.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        controlsRef.current?.stop();
      } catch {
        // reader already stopped
      }
      try {
        readerRef.current?.reset();
      } catch {
        // reader already reset
      }
      controlsRef.current = null;
    };
  }, [open, handleText]);

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = readerRef.current || new BrowserQRCodeReader();
    const url = URL.createObjectURL(file);
    try {
      const result = await reader.decodeFromImageUrl(url);
      if (result) {
        handleText(result.getText());
      } else {
        setError('No QR code found in that image.');
      }
    } catch {
      setError('Could not read a QR code from that image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Scan claim stub"
      description="Point the camera at the QR code on the customer's stub."
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-panel border border-line bg-black">
          <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full object-cover" />
          <div
            className="pointer-events-none absolute inset-6 rounded-panel border-2 border-white/80"
            aria-hidden="true"
          />
        </div>
        {error && (
          <p className="flex items-start gap-1.5 text-[12.5px] text-danger" role="alert">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>
          Upload QR image instead
        </Button>
        <p className="text-[12px] text-muted">
          No camera permission? Type the claim number (LS-…) in the search box instead.
        </p>
      </div>
    </Drawer>
  );
}

export default ScanClaimModal;
