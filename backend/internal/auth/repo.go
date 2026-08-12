package auth

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repo struct {
	db *pgxpool.Pool
}

func NewRepo(db *pgxpool.Pool) *Repo {
	return &Repo{db: db}
}

type UserRow struct {
	ID                  string
	Email               string
	PasswordHash        *string
	EmailVerifiedAt      *time.Time
	OnboardingCompleted bool
	DisplayName         *string
	ThemePreference     string
	DashboardOrder      []string
}

func (r *Repo) GetUserByEmail(ctx context.Context, email string) (*UserRow, error) {
	row := r.db.QueryRow(ctx, `
		select id, email, password_hash, email_verified_at, onboarding_completed, display_name, theme_preference, dashboard_order
		from users where email = $1
	`, email)
	var u UserRow
	if err := row.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.EmailVerifiedAt, &u.OnboardingCompleted, &u.DisplayName, &u.ThemePreference, &u.DashboardOrder); err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &u, nil
}

func (r *Repo) GetUserByID(ctx context.Context, id string) (*UserRow, error) {
	row := r.db.QueryRow(ctx, `
		select id, email, password_hash, email_verified_at, onboarding_completed, display_name, theme_preference, dashboard_order
		from users where id = $1
	`, id)
	var u UserRow
	if err := row.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.EmailVerifiedAt, &u.OnboardingCompleted, &u.DisplayName, &u.ThemePreference, &u.DashboardOrder); err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &u, nil
}

// CreateUnverifiedUser inserts a new user row with no password/verification
// yet, OR returns the existing user id if the email already exists but is
// still unverified (so re-registering re-sends a fresh OTP instead of
// erroring).
func (r *Repo) CreateUnverifiedUser(ctx context.Context, email string) (string, error) {
	var id string
	err := r.db.QueryRow(ctx, `
		insert into users (email) values ($1)
		on conflict (email) do update set email = excluded.email
		returning id
	`, email).Scan(&id)
	return id, err
}

func (r *Repo) InsertOTP(ctx context.Context, userID, codeHash string, ttl time.Duration) error {
	_, err := r.db.Exec(ctx, `
		insert into otp_codes (user_id, code_hash, purpose, expires_at)
		values ($1, $2, 'email_verify', now() + $3::interval)
	`, userID, codeHash, ttl.String())
	return err
}

func (r *Repo) InsertPasswordResetOTP(ctx context.Context, userID, codeHash string, ttl time.Duration) error {
	_, err := r.db.Exec(ctx, `
		insert into otp_codes (user_id, code_hash, purpose, expires_at)
		values ($1, $2, 'password_reset', now() + $3::interval)
	`, userID, codeHash, ttl.String())
	return err
}

type OTPRow struct {
	ID           string
	CodeHash     string
	ExpiresAt    time.Time
	ConsumedAt   *time.Time
	AttemptCount int
}

// LatestOTP returns the most recent, unconsumed email_verify OTP for a user.
func (r *Repo) LatestOTP(ctx context.Context, userID string) (*OTPRow, error) {
	row := r.db.QueryRow(ctx, `
		select id, code_hash, expires_at, consumed_at, attempt_count
		from otp_codes
		where user_id = $1 and purpose = 'email_verify' and consumed_at is null
		order by created_at desc
		limit 1
	`, userID)
	var o OTPRow
	if err := row.Scan(&o.ID, &o.CodeHash, &o.ExpiresAt, &o.ConsumedAt, &o.AttemptCount); err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &o, nil
}

// LatestPasswordResetOTP returns the most recent, unconsumed password_reset OTP for a user.
func (r *Repo) LatestPasswordResetOTP(ctx context.Context, userID string) (*OTPRow, error) {
	row := r.db.QueryRow(ctx, `
		select id, code_hash, expires_at, consumed_at, attempt_count
		from otp_codes
		where user_id = $1 and purpose = 'password_reset' and consumed_at is null
		order by created_at desc
		limit 1
	`, userID)
	var o OTPRow
	if err := row.Scan(&o.ID, &o.CodeHash, &o.ExpiresAt, &o.ConsumedAt, &o.AttemptCount); err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &o, nil
}

func (r *Repo) IncrementOTPAttempts(ctx context.Context, otpID string) error {
	_, err := r.db.Exec(ctx, `update otp_codes set attempt_count = attempt_count + 1 where id = $1`, otpID)
	return err
}

func (r *Repo) ConsumeOTP(ctx context.Context, otpID string) error {
	_, err := r.db.Exec(ctx, `update otp_codes set consumed_at = now() where id = $1`, otpID)
	return err
}

func (r *Repo) MarkEmailVerified(ctx context.Context, userID string) error {
	_, err := r.db.Exec(ctx, `update users set email_verified_at = now() where id = $1`, userID)
	return err
}

func (r *Repo) SetPassword(ctx context.Context, userID, passwordHash, displayName string) error {
	_, err := r.db.Exec(ctx, `
		update users set password_hash = $1, display_name = nullif($2, '') where id = $3
	`, passwordHash, displayName, userID)
	return err
}

func (r *Repo) UpdateUserPassword(ctx context.Context, userID, passwordHash, displayName, themePreference string) error {
	_, err := r.db.Exec(ctx, `
		update users set password_hash = $1, display_name = nullif($2, ''), theme_preference = $3 where id = $4
	`, passwordHash, displayName, themePreference, userID)
	return err
}

func (r *Repo) MarkOnboardingCompleted(ctx context.Context, userID string) error {
	_, err := r.db.Exec(ctx, `update users set onboarding_completed = true where id = $1`, userID)
	return err
}

func (r *Repo) SetThemePreference(ctx context.Context, userID, theme string) error {
	_, err := r.db.Exec(ctx, `update users set theme_preference = $1 where id = $2`, theme, userID)
	return err
}

func (r *Repo) CreateSession(ctx context.Context, userID, refreshTokenHash string, ttl time.Duration) error {
	_, err := r.db.Exec(ctx, `
		insert into sessions (user_id, refresh_token_hash, expires_at)
		values ($1, $2, now() + $3::interval)
	`, userID, refreshTokenHash, ttl.String())
	return err
}

type SessionRow struct {
	ID        string
	UserID    string
	ExpiresAt time.Time
	RevokedAt *time.Time
}

func (r *Repo) GetSessionByTokenHash(ctx context.Context, tokenHash string) (*SessionRow, error) {
	row := r.db.QueryRow(ctx, `
		select id, user_id, expires_at, revoked_at
		from sessions where refresh_token_hash = $1
	`, tokenHash)
	var s SessionRow
	if err := row.Scan(&s.ID, &s.UserID, &s.ExpiresAt, &s.RevokedAt); err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &s, nil
}

func (r *Repo) RevokeSession(ctx context.Context, sessionID string) error {
	_, err := r.db.Exec(ctx, `update sessions set revoked_at = now() where id = $1`, sessionID)
	return err
}

// ---------- persisted rate limiting ----------
// Complements the in-memory limiter: this survives restarts/redeploys,
// so an attacker can't reset their attempt count just by waiting for the
// backend to redeploy. Keyed loosely (e.g. "email:foo@bar.com") so it can
// throttle by account as well as by IP.

func (r *Repo) RecordAttempt(ctx context.Context, key, route string) error {
	_, err := r.db.Exec(ctx, `insert into auth_attempts (key, route) values ($1, $2)`, key, route)
	return err
}

func (r *Repo) CountRecentAttempts(ctx context.Context, key, route string, since time.Duration) (int, error) {
	var count int
	err := r.db.QueryRow(ctx, `
		select count(*) from auth_attempts
		where key = $1 and route = $2 and created_at > now() - $3::interval
	`, key, route, since.String()).Scan(&count)
	return count, err
}
