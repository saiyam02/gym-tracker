import { Dumbbell, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { imageUrl } from '../data/exercises';

/**
 * Option 1 for scrollable lists:
 * Shows a single crisp static "Hero" frame (peak contraction / end pose) by default,
 * cutting list image bandwidth in half and keeping lists calm.
 * Smoothly cross-fades Start ↔ End only on desktop hover, press-and-hold, or tapping the thumbnail's Play badge.
 */
export function ExerciseThumb({ images, name }: { images?: string[]; name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heldLong = useRef(false);

  const [everInView, setEverInView] = useState(false);
  const [heroOk, setHeroOk] = useState(false);
  const [altOk, setAltOk] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loadAlt, setLoadAlt] = useState(false);

  const hasImages = !!images && images.length > 0 && !failed;
  // Use peak contraction ("end" frame, images[1]) as the recognizable static hero pose
  const heroSrc = hasImages ? imageUrl(images[1] ?? images[0]) : '';
  const altSrc = hasImages && images.length > 1 ? imageUrl(images[0]) : null;

  useEffect(() => {
    if (!hasImages) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setEverInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.some((e) => e.isIntersecting);
        if (vis) setEverInView(true);
        else setPlaying(false); // auto-pause if scrolled off screen
      },
      { rootMargin: '220px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasImages]);

  const startPreview = () => {
    if (!altSrc) return;
    setLoadAlt(true);
    setPlaying(true);
  };

  if (!hasImages) {
    return (
      <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-line bg-card2 text-muted">
        <Dumbbell size={18} />
      </span>
    );
  }

  return (
    <span
      ref={ref}
      role={altSrc ? 'button' : undefined}
      tabIndex={altSrc ? 0 : undefined}
      aria-label={altSrc ? (playing ? `Pause ${name} preview` : `Preview ${name} movement`) : undefined}
      title={altSrc ? 'Tap or hover to preview movement' : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') startPreview();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setPlaying(false);
      }}
      onTouchStart={() => {
        if (!altSrc) return;
        heldLong.current = false;
        holdTimer.current = setTimeout(() => {
          heldLong.current = true;
          startPreview();
        }, 260);
      }}
      onTouchEnd={(e) => {
        if (holdTimer.current) clearTimeout(holdTimer.current);
        if (heldLong.current) {
          e.stopPropagation();
          e.preventDefault();
          setPlaying(false);
          heldLong.current = false;
        }
      }}
      onTouchMove={() => {
        if (holdTimer.current) clearTimeout(holdTimer.current);
      }}
      onClick={(e) => {
        if (!altSrc) return;
        e.stopPropagation();
        e.preventDefault();
        if (playing) setPlaying(false);
        else startPreview();
      }}
      onKeyDown={(e) => {
        if (!altSrc) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
          e.preventDefault();
          if (playing) setPlaying(false);
          else startPreview();
        }
      }}
      className={`relative block h-11 w-16 shrink-0 overflow-hidden rounded-lg border transition-colors ${
        playing ? 'border-accent' : 'border-line'
      } ${heroOk ? 'bg-white' : 'bg-card2'}`}
    >
      {everInView && (
        <>
          <img
            src={heroSrc}
            alt={name}
            loading="lazy"
            decoding="async"
            onLoad={() => setHeroOk(true)}
            onError={() => setFailed(true)}
            className={`h-full w-full object-cover transition-opacity duration-200 ${heroOk ? 'opacity-100' : 'opacity-0'}`}
          />
          {altSrc && loadAlt && heroOk && (
            <img
              src={altSrc}
              alt=""
              aria-hidden="true"
              decoding="async"
              onLoad={() => setAltOk(true)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                playing && altOk ? 'animate-rep-loop' : 'opacity-0'
              }`}
            />
          )}
          {altSrc && heroOk && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full backdrop-blur-xs transition ${
                playing ? 'bg-accent text-black' : 'bg-black/65 text-white'
              }`}
            >
              {playing ? <Pause size={9} fill="currentColor" /> : <Play size={9} fill="currentColor" className="ml-px" />}
            </span>
          )}
        </>
      )}
    </span>
  );
}
