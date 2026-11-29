import { ImageOff, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { imageUrl } from '../data/exercises';

/**
 * Exercise detail visual guide:
 * - Zero `onLoad` visibility gates (eliminates Safari / Service Worker cache race conditions that caused blank/stuck frames).
 * - Dark `bg-card2` container (never flashes white).
 * - Smooth 500ms cross-fade between Start (base layer, always visible) and End (overlay layer) every 1.5s,
 *   plus instant manual switching via Start / End buttons or horizontal swipe.
 */
export function ExerciseDemo({ images, name }: { images: string[]; name: string }) {
  const [step, setStep] = useState<0 | 1>(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (paused || images.length < 2) return;
    const timer = setInterval(() => {
      setStep((s) => (s === 0 ? 1 : 0));
    }, 1500);
    return () => clearInterval(timer);
  }, [paused, images.length]);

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
      onClick={() => images.length > 1 && setPaused((p) => !p)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current == null || images.length < 2) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) > 40) {
          setPaused(true);
          setStep(dx < 0 ? 1 : 0);
        }
      }}
      className="relative grid aspect-[3/2] w-full cursor-pointer overflow-hidden rounded-2xl border border-line bg-card2 select-none [grid-template-areas:'hero']"
    >
      {/* Frame 0 (Start): always rendered at full opacity as the solid base layer */}
      <img
        src={imageUrl(images[0])}
        alt={`${name} — start position`}
        loading="eager"
        decoding="sync"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover [grid-area:hero]"
      />

      {/* Frame 1 (End): stacked in the same CSS grid cell, smoothly cross-fading */}
      {images[1] && (
        <img
          src={imageUrl(images[1])}
          alt={`${name} — end position`}
          loading="eager"
          decoding="sync"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-opacity duration-500 ease-in-out [grid-area:hero] ${
            step === 1 ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {images.length > 1 && (
        <>
          <div className="z-10 flex items-end justify-between p-2.5 [grid-area:hero] pointer-events-none">
            <div className="flex gap-1.5 pointer-events-auto">
              {(['Start', 'End'] as const).map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPaused(true);
                    setStep(idx as 0 | 1);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    step === idx ? 'bg-accent text-black shadow-md' : 'bg-black/65 text-white/90 backdrop-blur-xs'
                  }`}
                >
                  {idx + 1}. {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPaused((p) => !p);
              }}
              className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs"
            >
              {paused ? (
                <>
                  <Play size={11} fill="currentColor" /> Play
                </>
              ) : (
                <>
                  <Pause size={11} fill="currentColor" /> Pause
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
