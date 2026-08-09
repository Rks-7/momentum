package auth

type RegisterRequest struct {
	Email string `json:"email" binding:"required,email"`
}

type VerifyOTPRequest struct {
	Email string `json:"email" binding:"required,email"`
	Code  string `json:"code" binding:"required,len=6"`
}

type SetPasswordRequest struct {
	PendingToken string `json:"pending_token" binding:"required"`
	Password     string `json:"password" binding:"required,min=8"`
	DisplayName  string `json:"display_name"`
}

type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

type RefreshRequest struct {
	RefreshToken string `json:"refresh_token" binding:"required"`
}

type AuthResponse struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	User         UserDTO `json:"user"`
}

type UserDTO struct {
	ID                  string   `json:"id"`
	Email               string   `json:"email"`
	DisplayName         string   `json:"display_name"`
	ThemePreference     string   `json:"theme_preference"`
	OnboardingCompleted bool     `json:"onboarding_completed"`
	DashboardOrder      []string `json:"dashboard_order"`
}
