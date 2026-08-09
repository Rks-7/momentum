package achievements

import "testing"

func TestApplyXP_NoLevelUpWhenBelowThreshold(t *testing.T) {
	level, xp, xpToNext, leveledUp := applyXP(1, 100, 500, 50)
	if level != 1 {
		t.Errorf("expected level to stay at 1, got %d", level)
	}
	if xp != 150 {
		t.Errorf("expected xp 150, got %d", xp)
	}
	if xpToNext != 500 {
		t.Errorf("expected xp_to_next unchanged at 500, got %d", xpToNext)
	}
	if leveledUp {
		t.Error("should not have leveled up")
	}
}

func TestApplyXP_LevelsUpExactlyAtThreshold(t *testing.T) {
	level, xp, xpToNext, leveledUp := applyXP(1, 480, 500, 20)
	if !leveledUp {
		t.Fatal("expected a level up when xp reaches xp_to_next exactly")
	}
	if level != 2 {
		t.Errorf("expected level 2, got %d", level)
	}
	if xp != 0 {
		t.Errorf("expected leftover xp of 0, got %d", xp)
	}
	if xpToNext != 625 { // 500 * 1.25
		t.Errorf("expected new xp_to_next of 625, got %d", xpToNext)
	}
}

func TestApplyXP_CarriesOverRemainder(t *testing.T) {
	level, xp, xpToNext, leveledUp := applyXP(1, 480, 500, 40)
	if !leveledUp {
		t.Fatal("expected a level up")
	}
	if level != 2 {
		t.Errorf("expected level 2, got %d", level)
	}
	if xp != 20 { // 480 + 40 - 500
		t.Errorf("expected leftover xp of 20, got %d", xp)
	}
	_ = xpToNext
}

func TestApplyXP_RollsOverMultipleLevelsInOneAward(t *testing.T) {
	// A single huge award (e.g. a bulk-import bonus) should be able to
	// cross more than one level threshold in one call.
	level, _, _, leveledUp := applyXP(1, 0, 100, 1000)
	if !leveledUp {
		t.Fatal("expected at least one level up")
	}
	if level <= 2 {
		t.Errorf("expected multiple level-ups from a 1000 XP award against a 100 XP threshold, got level %d", level)
	}
}

func TestApplyXP_ZeroAmountNeverChangesAnythingHere(t *testing.T) {
	// Note: AwardXP short-circuits amount<=0 before calling applyXP, but
	// applyXP itself should still be a safe no-op for 0.
	level, xp, xpToNext, leveledUp := applyXP(3, 50, 500, 0)
	if level != 3 || xp != 50 || xpToNext != 500 || leveledUp {
		t.Errorf("expected no change for a zero XP award, got level=%d xp=%d xpToNext=%d leveledUp=%v", level, xp, xpToNext, leveledUp)
	}
}
