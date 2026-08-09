package ratelimit

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Middleware rejects requests once a client IP exceeds `limit` requests
// within `window` for this particular route. Mount it per-route (not
// globally) so e.g. /auth/login and /auth/verify-otp can have different,
// appropriately strict limits.
func Middleware(limiter *Limiter, routeName string) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := routeName + ":" + c.ClientIP()
		if !limiter.Allow(key) {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error": "too many attempts, please wait a few minutes and try again",
			})
			return
		}
		c.Next()
	}
}
