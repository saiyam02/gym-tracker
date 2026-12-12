/**
 * Renders a crisp 1080×1920 (9:16) Instagram Story / WhatsApp Status PNG card
 * straight from a sanitized PublicShareSnapshot using pure HTML5 Canvas.
 */
import type { PublicShareSnapshot } from './share';
import { fmtDuration, fmtMuscle, fmtVolume, round, toDisplay } from './stats';

const W = 1080;
const H = 1920;
const BG = '#0a0a0b';
const CARD = '#141418';
const CARD2 = '#1c1c22';
const LINE = '#2a2a33';
const ACCENT = '#c6f432';
const MUTED = '#8e8e9a';
const FONT = '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBarbellIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  roundRect(ctx, x, y, size, size, size * 0.28);
  ctx.fillStyle = 'rgba(198,244,50,0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(198,244,50,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const s = (size * 0.62) / 512;
  const ox = x + size * 0.19;
  const oy = y + size * 0.19;
  ctx.fillStyle = ACCENT;
  const rect = (rx: number, ry: number, rw: number, rh: number, rr: number) => {
    roundRect(ctx, ox + rx * s, oy + ry * s, rw * s, rh * s, rr * s);
    ctx.fill();
  };
  rect(96, 236, 320, 40, 10);
  rect(116, 156, 54, 200, 16);
  rect(342, 156, 54, 200, 16);
  rect(64, 192, 42, 128, 14);
  rect(406, 192, 42, 128, 14);
  ctx.restore();
}

function drawMiniRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  stroke: number,
  ratio: number,
  paused?: boolean,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#26262f';
  ctx.lineWidth = stroke;
  ctx.stroke();

  if (paused) {
    ctx.fillStyle = MUTED;
    ctx.font = `700 ${Math.round(r * 0.85)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('II', cx, cy + 1);
  } else if (ratio > 0) {
    const clamped = Math.min(1, ratio);
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + clamped * Math.PI * 2);
    ctx.strokeStyle = clamped >= 1 ? ACCENT : '#a3c82c';
    ctx.lineWidth = stroke;
    ctx.lineCap = 'round';
    ctx.stroke();
    if (clamped >= 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = ACCENT;
      ctx.fill();
    }
  }
  ctx.restore();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1);
  return out + '…';
}

function fmtSignedWeight(kg: number, unit: 'kg' | 'lb') {
  const v = toDisplay(Math.abs(kg), unit) ?? 0;
  const sign = kg > 0.05 ? '+' : kg < -0.05 ? '−' : '';
  return `${sign}${round(v, 1)} ${unit}`;
}

export async function renderStoryCard(
  snapshot: PublicShareSnapshot,
  linkDisplay?: string,
): Promise<{ blob: Blob; dataUrl: string }> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // 1. Background + radial ambient glows
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(W * 0.5, 160, 40, W * 0.5, 160, 720);
  g1.addColorStop(0, 'rgba(198,244,50,0.20)');
  g1.addColorStop(0.55, 'rgba(198,244,50,0.04)');
  g1.addColorStop(1, 'rgba(198,244,50,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, 920);

  const g2 = ctx.createRadialGradient(W * 0.85, H - 240, 20, W * 0.85, H - 240, 560);
  g2.addColorStop(0, 'rgba(198,244,50,0.14)');
  g2.addColorStop(1, 'rgba(198,244,50,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, H - 820, W, 820);

  // Subtle dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let gx = 48; gx < W; gx += 48) {
    for (let gy = 48; gy < H; gy += 48) {
      ctx.fillRect(gx, gy, 3, 3);
    }
  }

  const PAD = 72;
  const INNER = W - PAD * 2;
  let y = 96;

  // 2. Top brand bar
  drawBarbellIcon(ctx, PAD, y, 76);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('Korsen', PAD + 98, y + 32);
  const kw = ctx.measureText('Korsen').width;
  ctx.fillStyle = ACCENT;
  ctx.fillText('.', PAD + 98 + kw, y + 32);

  ctx.fillStyle = MUTED;
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('LIFT · FUEL · TRANSFORM', PAD + 98, y + 64);

  // Verified pill top-right
  const pillText = 'PROOF OF PROGRESS';
  ctx.font = `700 18px ${FONT}`;
  const pw = ctx.measureText(pillText).width + 44;
  roundRect(ctx, W - PAD - pw, y + 16, pw, 44, 22);
  ctx.fillStyle = 'rgba(198,244,50,0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(198,244,50,0.38)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.textAlign = 'center';
  ctx.fillText(pillText, W - PAD - pw / 2, y + 39);

  y += 136;

  // 3. Hero Title
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ACCENT;
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(`${snapshot.timeframeLabel.toUpperCase()}  ·  ${snapshot.dateRange.toUpperCase()}`, PAD, y);
  y += 42;

  const title = `${snapshot.displayName}'s Log`;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 72px ${FONT}`;
  ctx.fillText(truncateText(ctx, title, INNER), PAD, y);
  y += 108;

  // 4. Build up to 4 headline metric tiles from enabled sections
  const tiles: { label: string; value: string; sub?: string; highlight?: boolean }[] = [];
  if (snapshot.workouts) {
    tiles.push({
      label: 'WORKOUTS',
      value: String(snapshot.workouts.count),
      sub: snapshot.workouts.totalMinutes > 0 ? `${fmtDuration(snapshot.workouts.totalMinutes * 60)} trained` : 'sessions logged',
      highlight: true,
    });
    if (snapshot.workouts.streakWeeks > 0 || snapshot.workouts.bestStreakWeeks > 0) {
      tiles.push({
        label: 'WEEK STREAK',
        value: `${snapshot.workouts.streakWeeks > 0 ? snapshot.workouts.streakWeeks : snapshot.workouts.bestStreakWeeks} wk${(snapshot.workouts.streakWeeks || snapshot.workouts.bestStreakWeeks) === 1 ? '' : 's'}`,
        sub: snapshot.workouts.streakWeeks > 0 ? `Best: ${snapshot.workouts.bestStreakWeeks} wks` : 'Best streak',
      });
    }
  }
  if (snapshot.nutrition) {
    tiles.push({
      label: 'FOOD LOGGED',
      value: `${snapshot.nutrition.totalTrackedDays}d`,
      sub: snapshot.nutrition.avgProteinG != null
        ? `${snapshot.nutrition.avgProteinG}g avg protein`
        : `${snapshot.nutrition.completeDays} complete days`,
    });
  }
  if (snapshot.strength && snapshot.strength.totalPRs > 0) {
    tiles.push({
      label: 'PRs HIT',
      value: String(snapshot.strength.totalPRs),
      sub: snapshot.strength.totalVolumeKg > 0 ? `${fmtVolume(snapshot.strength.totalVolumeKg, snapshot.unit)} lifted` : 'personal records',
    });
  } else if (snapshot.strength && snapshot.strength.totalVolumeKg > 0 && tiles.length < 4) {
    tiles.push({
      label: 'TOTAL VOLUME',
      value: fmtVolume(snapshot.strength.totalVolumeKg, snapshot.unit),
      sub: 'weight moved',
    });
  }
  if (snapshot.body?.muscleGainKg != null && tiles.length < 4) {
    tiles.push({
      label: 'EST. MUSCLE',
      value: fmtMuscle(snapshot.body.muscleGainKg, snapshot.unit, true),
      sub: 'science model',
    });
  }
  if (snapshot.body?.weightDeltaKg != null && tiles.length < 4) {
    tiles.push({
      label: 'WEIGHT CHANGE',
      value: fmtSignedWeight(snapshot.body.weightDeltaKg, snapshot.unit),
      sub: 'smoothed trend',
    });
  }

  const topTiles = tiles.slice(0, 4);
  if (topTiles.length > 0) {
    const gap = 22;
    const cols = topTiles.length === 1 ? 1 : 2;
    const tileW = (INNER - gap * (cols - 1)) / cols;
    const tileH = 196;
    topTiles.forEach((t, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const tx = PAD + col * (tileW + gap);
      const ty = y + row * (tileH + gap);

      roundRect(ctx, tx, ty, tileW, tileH, 28);
      ctx.fillStyle = t.highlight ? 'rgba(198,244,50,0.10)' : CARD;
      ctx.fill();
      ctx.strokeStyle = t.highlight ? 'rgba(198,244,50,0.45)' : LINE;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = t.highlight ? ACCENT : MUTED;
      ctx.font = `700 20px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(t.label, tx + 28, ty + 26);

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 62px ${FONT}`;
      ctx.fillText(truncateText(ctx, t.value, tileW - 56), tx + 28, ty + 62);

      if (t.sub) {
        ctx.fillStyle = MUTED;
        ctx.font = `600 22px ${FONT}`;
        ctx.fillText(truncateText(ctx, t.sub, tileW - 56), tx + 28, ty + 144);
      }
    });
    const rows = Math.ceil(topTiles.length / cols);
    y += rows * tileH + (rows - 1) * gap + 32;
  }

  // 5. Weekly Consistency Rings card (if Workouts or Nutrition enabled)
  const hasWorkoutRings = !!snapshot.workouts?.weeks.length;
  const hasFoodRings = !!snapshot.nutrition?.weeks.length && snapshot.nutrition.totalTrackedDays > 0;
  if (hasWorkoutRings || hasFoodRings) {
    const ringRows = (hasWorkoutRings ? 1 : 0) + (hasFoodRings ? 1 : 0);
    const boxH = ringRows === 2 ? 276 : 176;
    roundRect(ctx, PAD, y, INNER, boxH, 28);
    ctx.fillStyle = CARD;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = MUTED;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('WEEKLY CONSISTENCY RINGS', PAD + 30, y + 26);

    let ry = y + 92;
    const drawHabitRow = (label: string, weeks: { count: number; paused?: boolean }[], goal: number) => {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 24px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, PAD + 30, ry);

      const startX = PAD + 220;
      const avail = INNER - 250;
      const step = weeks.length > 1 ? avail / (weeks.length - 1) : 0;
      weeks.forEach((wk, i) => {
        const cx = weeks.length > 1 ? startX + i * step : startX + avail / 2;
        drawMiniRing(ctx, cx, ry, 24, 6, wk.count / Math.max(1, goal), wk.paused);
      });
      ry += 98;
    };

    if (hasWorkoutRings && snapshot.workouts) {
      drawHabitRow('Workouts', snapshot.workouts.weeks, snapshot.workouts.weeklyGoal);
    }
    if (hasFoodRings && snapshot.nutrition) {
      drawHabitRow('Food log', snapshot.nutrition.weeks, 7);
    }
    y += boxH + 28;
  }

  // 6. Body Recomp Delta Card (strictly deltas + normalized curve)
  if (snapshot.body && (snapshot.body.weightDeltaKg != null || snapshot.body.muscleGainKg != null)) {
    const boxH = 210;
    roundRect(ctx, PAD, y, INNER, boxH, 28);
    ctx.fillStyle = CARD;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = MUTED;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('BODY RECOMP', PAD + 30, y + 26);

    let mx = PAD + 30;
    if (snapshot.body.weightDeltaKg != null) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 46px ${FONT}`;
      ctx.fillText(fmtSignedWeight(snapshot.body.weightDeltaKg, snapshot.unit), mx, y + 72);
      ctx.fillStyle = MUTED;
      ctx.font = `600 22px ${FONT}`;
      ctx.fillText(
        snapshot.body.weightDeltaKg < -0.05 ? 'Body weight lost' : snapshot.body.weightDeltaKg > 0.05 ? 'Body weight gained' : 'Body weight',
        mx,
        y + 134,
      );
      mx += 290;
    }
    if (snapshot.body.muscleGainKg != null) {
      ctx.fillStyle = ACCENT;
      ctx.font = `800 46px ${FONT}`;
      ctx.fillText(fmtMuscle(snapshot.body.muscleGainKg, snapshot.unit, true), mx, y + 72);
      ctx.fillStyle = MUTED;
      ctx.font = `600 22px ${FONT}`;
      ctx.fillText('Est. lean muscle', mx, y + 134);
    }

    // Draw normalized delta sparkline on right side if >= 2 points
    const pts = snapshot.body.deltaCurve;
    if (pts.length >= 2) {
      const sx = PAD + INNER - 290;
      const sy = y + 66;
      const sw = 250;
      const sh = 104;
      const min = Math.min(...pts);
      const max = Math.max(...pts);
      const span = Math.max(0.2, max - min);
      ctx.save();
      ctx.beginPath();
      pts.forEach((v, i) => {
        const px = sx + (i / (pts.length - 1)) * sw;
        const py = sy + sh - ((v - min) / span) * sh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      const lastX = sx + sw;
      const lastY = sy + sh - ((pts[pts.length - 1] - min) / span) * sh;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 8, 0, Math.PI * 2);
      ctx.fillStyle = ACCENT;
      ctx.fill();
      ctx.restore();
    }

    y += boxH + 28;
  }

  // 7. Top PRs / Volume Fun Fact card (if Strength enabled & room remains)
  if (snapshot.strength && (snapshot.strength.topPRs.length > 0 || snapshot.strength.volumeFun) && y < H - 430) {
    const hasPRs = snapshot.strength.topPRs.length > 0;
    const boxH = hasPRs ? 210 : 124;
    roundRect(ctx, PAD, y, INNER, boxH, 28);
    ctx.fillStyle = CARD;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = MUTED;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(hasPRs ? 'STANDOUT PERSONAL RECORDS' : 'TOTAL WEIGHT MOVED', PAD + 30, y + 26);

    if (hasPRs) {
      const gap = 16;
      const count = snapshot.strength.topPRs.length;
      const cw = (INNER - 60 - gap * (count - 1)) / count;
      snapshot.strength.topPRs.forEach((pr, i) => {
        const cx = PAD + 30 + i * (cw + gap);
        const cy = y + 70;
        roundRect(ctx, cx, cy, cw, 110, 20);
        ctx.fillStyle = CARD2;
        ctx.fill();
        ctx.fillStyle = ACCENT;
        ctx.font = `800 32px ${FONT}`;
        ctx.fillText(truncateText(ctx, pr.value, cw - 28), cx + 16, cy + 20);
        ctx.fillStyle = '#e5e5ec';
        ctx.font = `600 20px ${FONT}`;
        ctx.fillText(truncateText(ctx, pr.exercise, cw - 28), cx + 16, cy + 68);
      });
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 28px ${FONT}`;
      ctx.fillText(truncateText(ctx, snapshot.strength.volumeFun, INNER - 60), PAD + 30, y + 66);
    }

    y += boxH + 28;
  }

  // 8. Badges strip (if room remains)
  if (snapshot.badges && snapshot.badges.length > 0 && y < H - 320) {
    const shown = snapshot.badges.slice(0, 5);
    ctx.fillStyle = MUTED;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`BADGES EARNED · ${snapshot.badges.length}`, PAD + 4, y);
    y += 38;

    let bx = PAD;
    for (const b of shown) {
      const label = `${b.emoji} ${b.name}`;
      ctx.font = `600 22px ${FONT}`;
      const bw = ctx.measureText(label).width + 36;
      if (bx + bw > W - PAD) break;
      roundRect(ctx, bx, y, bw, 56, 28);
      ctx.fillStyle = 'rgba(198,244,50,0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(198,244,50,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 18, y + 29);
      bx += bw + 14;
    }
  }

  // 9. Bottom Viral Footer CTA
  const footY = H - 252;
  roundRect(ctx, PAD, footY, INNER, 172, 32);
  ctx.fillStyle = ACCENT;
  ctx.fill();

  ctx.fillStyle = '#0a0a0b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 38px ${FONT}`;
  ctx.fillText('Build your own proof on Korsen.', PAD + 38, footY + 32);

  ctx.font = `600 24px ${FONT}`;
  ctx.fillStyle = 'rgba(10,10,11,0.78)';
  ctx.fillText('Log workouts · Scan meals with AI · Track real muscle — Free', PAD + 38, footY + 86);

  if (linkDisplay) {
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = '#0a0a0b';
    ctx.fillText(truncateText(ctx, linkDisplay, INNER - 76), PAD + 38, footY + 126);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not export image'))), 'image/png'),
  );
  return { blob, dataUrl };
}
