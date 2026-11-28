import { BarcodeFormat, BrowserMultiFormatReader, DecodeHintType } from '@zxing/library';
import { Camera, Loader2, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { lookupBarcode } from '../lib/foodApi';
import type { FoodItem } from '../types';
import { Button, Sheet } from './ui';

function makeFoodBarcodeReader() {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
  ]);
  return new BrowserMultiFormatReader(hints, 250);
}

export function BarcodeScanner({
  open,
  onClose,
  onFound,
  onNotFound,
}: {
  open: boolean;
  onClose: () => void;
  onFound: (food: FoodItem) => void;
  onNotFound: (barcode: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const [camErr, setCamErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const handleCode = async (code: string) => {
    const clean = code.replace(/\D/g, '');
    if (!clean || busy) return;
    setBusy(true);
    setMsg(`Looking up ${clean}…`);
    try {
      const food = await lookupBarcode(clean);
      setBusy(false);
      setMsg(null);
      if (food) {
        navigator.vibrate?.(40);
        onFound(food);
      } else {
        onNotFound(clean);
      }
    } catch {
      setBusy(false);
      setMsg('Network error looking up barcode. Check connection or scan the nutrition label.');
    }
  };

  useEffect(() => {
    if (!open) return;
    setCamErr(null);
    setMsg(null);
    let stopped = false;
    const reader = makeFoodBarcodeReader();

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !videoRef.current) {
          setCamErr('Camera unavailable in this browser — type barcode or scan from a photo below.');
          return;
        }
        await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (res) => {
            if (res && !stopped) {
              stopped = true;
              reader.reset();
              void handleCode(res.getText());
            }
          },
        );
      } catch {
        if (!stopped) setCamErr('Camera permission denied or unavailable — use photo or manual code below.');
      }
    })();

    return () => {
      stopped = true;
      reader.reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const scanPhotoFile = async (file: File) => {
    setBusy(true);
    setMsg('Reading barcode from photo…');
    const url = URL.createObjectURL(file);
    try {
      const reader = makeFoodBarcodeReader();
      const res = await reader.decodeFromImageUrl(url);
      URL.revokeObjectURL(url);
      setBusy(false);
      await handleCode(res.getText());
    } catch {
      URL.revokeObjectURL(url);
      setBusy(false);
      setMsg('Could not detect a barcode in that photo. Try typing the digits below or use Scan Label.');
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Scan food barcode">
      <div className="space-y-3">
        {!camErr ? (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-line bg-black">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-28 w-56 rounded-2xl border-2 border-accent/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
            <div className="absolute inset-x-0 bottom-2 text-center text-xs text-white/80">
              Point at UK / EU / US packet barcode
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-line bg-card2 p-3 text-xs text-muted">{camErr}</div>
        )}

        {msg && (
          <div className="flex items-center justify-center gap-2 rounded-xl bg-card2 p-2.5 text-sm">
            {busy && <Loader2 size={16} className="animate-spin text-accent" />}
            <span>{msg}</span>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => e.target.files?.[0] && scanPhotoFile(e.target.files[0])}
        />
        <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Camera size={18} /> Scan barcode from photo
        </Button>

        <div className="flex gap-2 pt-1">
          <input
            className="input flex-1"
            inputMode="numeric"
            placeholder="Or type barcode digits (e.g. 5000169…)"
            value={manual}
            onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))}
          />
          <Button disabled={manual.length < 6 || busy} onClick={() => handleCode(manual)}>
            <Search size={16} /> Look up
          </Button>
        </div>
        <p className="text-[11px] text-muted">
          Powered by Open Food Facts UK (Tesco, Sainsbury's, Aldi, M&S, Waitrose, Myprotein, Grenade, Huel…). If a packet isn't listed, use <b>Label OCR</b> to read the nutrition table directly.
        </p>
      </div>
    </Sheet>
  );
}
