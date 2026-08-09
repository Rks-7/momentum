package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"momentum-backend/internal/auth"
)

const UserIDKey = "userID"

// RequireAuth validates "Authorization: Bearer <access_token>" and rejects
// pending (email-verified-but-no-password) tokens from every real endpoint.
func RequireAuth(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		if !strings.HasPrefix(header, "Bearer ") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing or invalid Authorization header"})
			return
		}
		tokenStr := strings.TrimPrefix(header, "Bearer ")
		claims, err := auth.ParseToken(jwtSecret, tokenStr)
		if err != nil || claims.Subject == "pending_password" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired token"})
			return
		}
		c.Set(UserIDKey, claims.UserID)
		c.Next()
	}
}
