import { describe, expect, it } from 'vitest';
import { buildShareSnapshot, type SharePrivacy } from '../share';
import { assembleStats, build90DayPersona, makeSettings } from './fixtures';

const ALL_ON: SharePrivacy = {
  displayName: 'Saiyam',
  showWorkouts: true,
  showStrength: true,
  showNutrition: true,
  showCalories: false,
  showBodyDelta: true,
  showBadges: true,
};

describe('Share Progress snapshots — math consistency & strict privacy', () => {
  it('guarantees timeframe monotonicity: 30d <= 90d <= all for workouts, volume, food & muscle gain', () => {
    const persona = build90DayPersona({ startBf: 18.8, endBf: 15.6, bfSource: 'tape' });
    const s30 = buildShareSnapshot(persona, '30d', ALL_ON);
    const s90 = buildShareSnapshot(persona, '90d', ALL_ON);
    const sAll = buildShareSnapshot(persona, 'all', ALL_ON);

    // Date ranges must always be valid formatted dates across every timeframe
    for (const s of [s30, s90, sAll]) {
      expect(s.dateRange).not.toContain('Invalid');
      expect(s.dateRange).not.toContain('NaN');
      expect(s.dateRange.length).toBeGreaterThan(5);
    }

    expect(s30.workouts!.count).toBeLessThanOrEqual(s90.workouts!.count);
    expect(s90.workouts!.count).toBeLessThanOrEqual(sAll.workouts!.count);

    expect(s30.strength!.totalVolumeKg).toBeLessThanOrEqual(s90.strength!.totalVolumeKg);
    expect(s90.strength!.totalVolumeKg).toBeLessThanOrEqual(sAll.strength!.totalVolumeKg);

    expect(s30.nutrition!.totalTrackedDays).toBeLessThanOrEqual(s90.nutrition!.totalTrackedDays);
    expect(s90.nutrition!.totalTrackedDays).toBeLessThanOrEqual(sAll.nutrition!.totalTrackedDays);

    // CRITICAL INVARIANT (caught in real testing!): 90d muscle gain MUST NEVER exceed All-time!
    const m30 = s30.body?.muscleGainKg ?? 0;
    const m90 = s90.body?.muscleGainKg ?? 0;
    const mAll = sAll.body?.muscleGainKg ?? 0;
    expect(m30).toBeLessThanOrEqual(m90 + 0.005);
    expect(m90).toBeLessThanOrEqual(mAll + 0.005);
    expect(m30).toBeGreaterThan(0);
    expect(m90).toBeGreaterThan(0);
  });

  it('strictly omits deselected sections from snapshot JSON (true data minimization)', () => {
    const persona = build90DayPersona();
    const minimal = buildShareSnapshot(persona, '90d', {
      displayName: '',
      showWorkouts: true,
      showStrength: false,
      showNutrition: false,
      showCalories: false,
      showBodyDelta: false,
      showBadges: false,
    });
    expect(minimal.displayName).toBe('Korsen Athlete');
    expect(minimal.workouts).toBeDefined();
    expect(minimal.strength).toBeUndefined();
    expect(minimal.nutrition).toBeUndefined();
    expect(minimal.body).toBeUndefined();
    expect(minimal.badges).toBeUndefined();
  });

  it('never leaks exact raw body weight or calories when calories are toggled off', () => {
    const persona = build90DayPersona({ startWeightKg: 78.4, endWeightKg: 75.3 });
    const snap = buildShareSnapshot(persona, '90d', ALL_ON);
    const json = JSON.stringify(snap);

    expect(snap.nutrition?.avgKcal).toBeNull();
    expect(json).not.toContain('78.4');
    expect(json).not.toContain('75.3');
    // Delta curve must always start anchored at 0 so exact weight cannot be reverse-engineered
    expect(snap.body?.deltaCurve[0]).toBe(0);
    expect(snap.body?.weightDeltaKg).toBeLessThan(-2.0);
  });

  it('handles brand-new empty user cleanly with zero NaNs', () => {
    const empty = assembleStats({
      settings: makeSettings(),
      workouts: [],
      rawBodyLogs: [],
      foodDays: [],
      checkins: [],
      lifeEvents: [],
    });
    const snap = buildShareSnapshot(empty, '90d', ALL_ON);
    expect(JSON.stringify(snap)).not.toContain('NaN');
    expect(snap.workouts?.count).toBe(0);
    expect(snap.body).toBeUndefined();
  });
});
