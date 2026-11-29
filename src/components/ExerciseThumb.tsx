import { Dumbbell } from 'lucide-react';
import { useState } from 'react';
import { imageUrl } from '../data/exercises';

/**
 * Picks the single most recognizable static frame for an exercise:
 * - Deadlifts / RDLs: frame 0 (hinged over gripping the bar; frame 1 is just standing upright)
 * - Cable Crossover: frame 0 (arms wide holding cables)
 * - Treadmill / Stationary Bike: frame 0 (full machine view rather than shoulder crop)
 * - Everything else (~95% of lifts): frame 1 (the active contraction — bottom of squat/bench/lunge/push-up, top of curl/pull-up/row/raise/plank)
 */
export function pickHeroImage(images: string[], name: string): string {
  if (images.length < 2) return images[0];
  const n = name.toLowerCase();
  if (
    n.includes('deadlift') ||
    n.includes('crossover') ||
    n.includes('treadmill') ||
    n.includes('stationary bike') ||
    n.includes('bicycling')
  ) {
    return images[0];
  }
  return images[1];
}

/**
 * Clean, single-image static thumbnail for exercise lists.
 * Uses native lazy loading and dark card background (zero white flashes, minimal bandwidth).
 */
export function ExerciseThumb({ images, name }: { images?: string[]; name: string }) {
  const [failed, setFailed] = useState(false);

  if (!images || images.length === 0 || failed) {
    return (
      <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-line bg-card2 text-muted">
        <Dumbbell size={18} />
      </span>
    );
  }

  return (
    <span className="block h-11 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-card2">
      <img
        src={imageUrl(pickHeroImage(images, name))}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
