package config

import (
	"reflect"
	"testing"
)

func TestParseOrigins(t *testing.T) {
	cases := []struct {
		raw  string
		want []string
	}{
		{"https://app.vercel.app/", []string{"https://app.vercel.app"}},
		{"https://app.vercel.app, http://localhost:5173/", []string{"https://app.vercel.app", "http://localhost:5173"}},
		{"", []string{"http://localhost:5173"}},
	}
	for _, tc := range cases {
		got := parseOrigins(tc.raw)
		if !reflect.DeepEqual(got, tc.want) {
			t.Errorf("parseOrigins(%q) = %v, want %v", tc.raw, got, tc.want)
		}
	}
}
