import { ImageOff, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { imageUrl } from '../data/exercises';

/**
 * Option 2 for Exercise Detail view:
 * Stacks both images (Start stays solid at 100% opacity underneath so background never flashes through;
 * End sits on top and cross-fades smoothly over 420ms ease-in-out every 1.4s once both images are loaded).
 */
export function ExerciseDemo({ images, name }: { images: string[]; name: string }) {
  const [frame, setFrame] = useState<0 | 1>(0);
  const [paused, setPaused] = useState(false);
  const [startReady, setStartReady] = useState(false);
  const [endReady, setEndReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const bothReady = startReady && (images.length < 2 || endReady);

  useEffect(() => {
    setFrame(0);
    setPaused(false);
    setStartReady(false);
    setEndReady(false);
    setFailed(false);
  }, [images]);

  useEffect(() => {
    if (paused || images.length < 2 || !bothReady) return;
    const t = setInterval(() => setFrame((f) => (f === 0 ? 1 : 0)), 1400);
    return () => clearInterval(t);
  }, [paused, images.length, bothReady]);

  if (!images.length) return null;
  if (failed) {
    return (
      <div className="flex aspect-[3/2] items-center justify-center gap-2 rounded-2xl border border-line bg-card text-sm text-muted">
        <ImageOff size={18} /> Demo images need an internet connection
      </div>
    );
  }

  return (
    <div
      onClick={() => setPaused((p) => !p)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setPaused((p) => !p)}
      aria-label={paused ? 'Play movement diagram' : 'Pause movement diagram'}
      className="relative block aspect-[3/2] w-full cursor-pointer overflow-hidden rounded-2xl border border-line bg-white select-none"
    >
      {/* Base layer: Start position stays solid opacity-100 so white never bleeds through mid-fade */}
      <img
        src={imageUrl(images[0])}
        alt={`${name} — start position`}
        decoding="async"
        onLoad={() => setStartReady(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-contain transition-opacity duration-300 ${startReady ? 'opacity-100' : 'opacity-0'}`}
      />

      {/* Top layer: End position smoothly cross-fades over 420ms ease-in-out */}
      {images[1] && (
        <img
          src={imageUrl(images[1])}
          alt={`${name} — end position`}
          decoding="async"
          onLoad={() => setEndReady(true)}
          onError={() => setFailed(true)}
          style={{ transition: 'opacity 420ms ease-in-out' }}
          className={`absolute inset-0 h-full w-full object-contain will-change-[opacity] ${
            frame === 1 && endReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {images.length > 1 && (
        <div className="absolute bottom-2.5 left-2.5 flex gap-1.5">
          {(['Start', 'End'] as const).map((lbl, i) => (
            <button
              key={lbl}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFrame(i as 0 | 1);
                setPaused(true);
              }}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-300 ${
                frame === i ? 'bg-black text-white shadow-sm' : 'bg-black/35 text-white/85'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}

      {images.length > 1 && (
        <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
          {paused ? <><Play size={11} fill="currentColor" /> Paused</> : <><Pause size={11} fill="currentColor" /> Auto</>}
        </span>
      )}
    </div>
  );
}
