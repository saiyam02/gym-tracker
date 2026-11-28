import { Dumbbell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { imageUrl } from '../data/exercises';

/**
 * Compact 3:2 exercise thumbnail for list rows.
 * Lazily loads when scrolled near the viewport and smoothly loops between
 * the start and end photos (like a GIF) on the GPU compositor.
 */
export function ExerciseThumb({ images, name }: { images?: string[]; name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  const [startOk, setStartOk] = useState(false);
  const [endOk, setEndOk] = useState(false);
  const [failed, setFailed] = useState(false);

  const hasImages = !!images && images.length > 0 && !failed;

  useEffect(() => {
    if (!hasImages || inView) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '240px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasImages, inView]);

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
      className={`relative block h-11 w-16 shrink-0 overflow-hidden rounded-lg border border-line ${startOk ? 'bg-white' : 'bg-card2'}`}
    >
      {inView && (
        <>
          <img
            src={imageUrl(images[0])}
            alt={name}
            loading="lazy"
            decoding="async"
            onLoad={() => setStartOk(true)}
            onError={() => setFailed(true)}
            className={`h-full w-full object-cover transition-opacity duration-200 ${startOk ? 'opacity-100' : 'opacity-0'}`}
          />
          {images[1] && startOk && (
            <img
              src={imageUrl(images[1])}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              onLoad={() => setEndOk(true)}
              className={`absolute inset-0 h-full w-full object-cover ${endOk ? 'animate-rep-loop' : 'opacity-0'}`}
            />
          )}
        </>
      )}
    </span>
  );
}
