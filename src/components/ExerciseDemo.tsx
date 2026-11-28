import { ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { imageUrl } from '../data/exercises';

/** Start/end position photos that alternate like a slow GIF. Tap to pause. */
export function ExerciseDemo({ images, name }: { images: string[]; name: string }) {
  const [frame, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (paused || images.length < 2) return;
    const t = setInterval(() => setFrame((f) => (f + 1) % images.length), 1100);
    return () => clearInterval(t);
  }, [paused, images.length]);

  if (!images.length) return null;
  if (failed) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center gap-2 rounded-2xl border border-line bg-card text-sm text-muted">
        <ImageOff size={18} /> Demo images need an internet connection
      </div>
    );
  }
  return (
    <button onClick={() => setPaused(!paused)} className="relative block w-full overflow-hidden rounded-2xl border border-line bg-white">
      {images.map((p, i) => (
        <img
          key={p}
          src={imageUrl(p)}
          alt={`${name} — ${i === 0 ? 'start' : 'end'} position`}
          onError={() => setFailed(true)}
          className={`w-full object-contain transition-opacity duration-300 ${i === 0 ? 'relative' : 'absolute inset-0 h-full'} ${i === frame ? 'opacity-100' : 'opacity-0'}`}
        />
      ))}
      {images.length > 1 && (
        <div className="absolute bottom-2 left-2 flex gap-1.5">
          {images.map((_, i) => (
            <span key={i} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${i === frame ? 'bg-black text-white' : 'bg-black/30 text-white/80'}`}>
              {i === 0 ? 'Start' : 'End'}
            </span>
          ))}
        </div>
      )}
      {paused && <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">Paused · tap to play</span>}
    </button>
  );
}
