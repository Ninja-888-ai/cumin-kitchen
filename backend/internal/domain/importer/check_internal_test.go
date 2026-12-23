package importer

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

// Without an effort a local model thinks for minutes on the check.
func TestCheckRequest_AsksForLowEffort(t *testing.T) {
	assert.Equal(t, "low", checkRequest("m", &Draft{}, "en").Effort)
}
