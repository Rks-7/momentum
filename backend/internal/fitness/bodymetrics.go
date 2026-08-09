package fitness

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"momentum-backend/internal/middleware"
)

type BodyMetricsHandler struct {
	db *pgxpool.Pool
}

func NewBodyMetricsHandler(db *pgxpool.Pool) *BodyMetricsHandler {
	return &BodyMetricsHandler{db: db}
}

func (h *BodyMetricsHandler) RegisterRoutes(rg *gin.RouterGroup) {
	fitness := rg.Group("/fitness")
	fitness.GET("/body-metrics", h.ListBodyMetrics)
	fitness.POST("/body-metrics", h.UpsertBodyMetric)
	fitness.DELETE("/body-metrics/:id", h.DeleteBodyMetric)
	fitness.GET("/nutrition", h.ListNutrition)
	fitness.POST("/nutrition", h.UpsertNutrition)
	fitness.DELETE("/nutrition/:id", h.DeleteNutrition)
	fitness.GET("/calorie-goal", h.GetCalorieGoal)
	fitness.PUT("/calorie-goal", h.SetCalorieGoal)
}

// ---------- Body Metrics ----------

type BodyMetricDTO struct {
	ID         string   `json:"id"`
	RecordedOn string   `json:"recorded_on"`
	WeightKg   *float64 `json:"weight_kg"`
	BodyFatPct *float64 `json:"body_fat_pct"`
	ChestCm    *float64 `json:"chest_cm"`
	WaistCm    *float64 `json:"waist_cm"`
	HipsCm     *float64 `json:"hips_cm"`
	BicepCm    *float64 `json:"bicep_cm"`
	ThighCm    *float64 `json:"thigh_cm"`
}

type bodyMetricReq struct {
	RecordedOn string   `json:"recorded_on"`
	WeightKg   *float64 `json:"weight_kg"`
	BodyFatPct *float64 `json:"body_fat_pct"`
	ChestCm    *float64 `json:"chest_cm"`
	WaistCm    *float64 `json:"waist_cm"`
	HipsCm     *float64 `json:"hips_cm"`
	BicepCm    *float64 `json:"bicep_cm"`
	ThighCm    *float64 `json:"thigh_cm"`
}

func (h *BodyMetricsHandler) ListBodyMetrics(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	rows, err := h.db.Query(c, `
		select id, recorded_on, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, bicep_cm, thigh_cm
		from body_metrics where user_id = $1 order by recorded_on desc limit 365
	`, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load body metrics"})
		return
	}
	defer rows.Close()

	var result []BodyMetricDTO
	for rows.Next() {
		var m BodyMetricDTO
		var recordedOn time.Time
		if err := rows.Scan(&m.ID, &recordedOn, &m.WeightKg, &m.BodyFatPct, &m.ChestCm, &m.WaistCm, &m.HipsCm, &m.BicepCm, &m.ThighCm); err != nil {
			continue
		}
		m.RecordedOn = recordedOn.Format("2006-01-02")
		result = append(result, m)
	}
	if result == nil {
		result = []BodyMetricDTO{}
	}
	c.JSON(http.StatusOK, result)
}

func (h *BodyMetricsHandler) UpsertBodyMetric(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var req bodyMetricReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}
	if req.RecordedOn == "" {
		req.RecordedOn = time.Now().Format("2006-01-02")
	}

	var id string
	err := h.db.QueryRow(c, `
		insert into body_metrics (user_id, recorded_on, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, bicep_cm, thigh_cm)
		values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		on conflict (user_id, recorded_on) do update set
			weight_kg = coalesce(excluded.weight_kg, body_metrics.weight_kg),
			body_fat_pct = coalesce(excluded.body_fat_pct, body_metrics.body_fat_pct),
			chest_cm = coalesce(excluded.chest_cm, body_metrics.chest_cm),
			waist_cm = coalesce(excluded.waist_cm, body_metrics.waist_cm),
			hips_cm = coalesce(excluded.hips_cm, body_metrics.hips_cm),
			bicep_cm = coalesce(excluded.bicep_cm, body_metrics.bicep_cm),
			thigh_cm = coalesce(excluded.thigh_cm, body_metrics.thigh_cm)
		returning id
	`, userID, req.RecordedOn, req.WeightKg, req.BodyFatPct, req.ChestCm, req.WaistCm, req.HipsCm, req.BicepCm, req.ThighCm).Scan(&id)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not save body metric: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"id": id})
}

func (h *BodyMetricsHandler) DeleteBodyMetric(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	id := c.Param("id")
	_, err := h.db.Exec(c, `delete from body_metrics where id = $1 and user_id = $2`, id, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}

// ---------- Nutrition ----------

type NutritionDTO struct {
	ID         string  `json:"id"`
	RecordedOn string  `json:"recorded_on"`
	Calories   int     `json:"calories"`
	ProteinG   float64 `json:"protein_g"`
	CarbsG     float64 `json:"carbs_g"`
	FatG       float64 `json:"fat_g"`
	Note       *string `json:"note"`
}

type nutritionReq struct {
	RecordedOn string  `json:"recorded_on"`
	Calories   int     `json:"calories"`
	ProteinG   float64 `json:"protein_g"`
	CarbsG     float64 `json:"carbs_g"`
	FatG       float64 `json:"fat_g"`
	Note       *string `json:"note"`
}

func (h *BodyMetricsHandler) ListNutrition(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	rows, err := h.db.Query(c, `
		select id, recorded_on, calories, protein_g, carbs_g, fat_g, note
		from nutrition_entries where user_id = $1 order by recorded_on desc limit 365
	`, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load nutrition entries"})
		return
	}
	defer rows.Close()

	var result []NutritionDTO
	for rows.Next() {
		var n NutritionDTO
		var recordedOn time.Time
		if err := rows.Scan(&n.ID, &recordedOn, &n.Calories, &n.ProteinG, &n.CarbsG, &n.FatG, &n.Note); err != nil {
			continue
		}
		n.RecordedOn = recordedOn.Format("2006-01-02")
		result = append(result, n)
	}
	if result == nil {
		result = []NutritionDTO{}
	}
	c.JSON(http.StatusOK, result)
}

func (h *BodyMetricsHandler) UpsertNutrition(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var req nutritionReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}
	if req.RecordedOn == "" {
		req.RecordedOn = time.Now().Format("2006-01-02")
	}

	var id string
	err := h.db.QueryRow(c, `
		insert into nutrition_entries (user_id, recorded_on, calories, protein_g, carbs_g, fat_g, note)
		values ($1, $2, $3, $4, $5, $6, $7)
		on conflict (user_id, recorded_on) do update set
			calories = excluded.calories,
			protein_g = excluded.protein_g,
			carbs_g = excluded.carbs_g,
			fat_g = excluded.fat_g,
			note = excluded.note
		returning id
	`, userID, req.RecordedOn, req.Calories, req.ProteinG, req.CarbsG, req.FatG, req.Note).Scan(&id)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not save nutrition entry: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"id": id})
}

func (h *BodyMetricsHandler) DeleteNutrition(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	id := c.Param("id")
	_, err := h.db.Exec(c, `delete from nutrition_entries where id = $1 and user_id = $2`, id, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}

// ---------- Calorie Goal ----------

func (h *BodyMetricsHandler) GetCalorieGoal(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var goal int
	err := h.db.QueryRow(c, `select daily_calorie_goal from users where id = $1`, userID).Scan(&goal)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not load calorie goal"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"daily_calorie_goal": goal})
}

type calorieGoalReq struct {
	Goal int `json:"daily_calorie_goal" binding:"required,gt=0"`
}

func (h *BodyMetricsHandler) SetCalorieGoal(c *gin.Context) {
	userID := c.GetString(middleware.UserIDKey)
	var req calorieGoalReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid goal"})
		return
	}
	_, err := h.db.Exec(c, `update users set daily_calorie_goal = $1 where id = $2`, req.Goal, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not save calorie goal"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"daily_calorie_goal": req.Goal})
}
