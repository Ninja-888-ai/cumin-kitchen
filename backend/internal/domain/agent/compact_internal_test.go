package agent

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/llm"
)

// The compact schema keeps every field, enum and required list, also a field
// that is named like a schema word, and drops limits, long
// notes and what needs the preset tools.
func TestCompactSchema(t *testing.T) {
	t.Parallel()
	long := `"a note that says far more about this one field than a model needs to know in order to fill it in well"`
	in := `{"type":"object","required":["op"],"additionalProperties":false,"properties":{
		"op":{"type":"string","enum":["add","move"],"minLength":1},
		"mode":{"type":"string","enum":["plan","routine"]},
		"preset_id":{"type":"integer"},
		"pattern":{"type":"string","pattern":"^x$","description":"short note"},
		"cells":{"type":"array","minItems":1,"maxItems":21,"items":{"type":"object","properties":{"slot_id":{"type":"integer","minimum":1,"description":` + long + `}}}}}}`
	want := `{"type":"object","required":["op"],"additionalProperties":false,"properties":{
		"op":{"type":"string","enum":["add","move"]},
		"mode":{"type":"string","enum":["plan"]},
		"pattern":{"type":"string","description":"short note"},
		"cells":{"type":"array","items":{"type":"object","properties":{"slot_id":{"type":"integer"}}}}}}`
	assert.JSONEq(t, want, string(compactSchema(json.RawMessage(in))))
	assert.Equal(t, "not json", string(compactSchema(json.RawMessage("not json"))))
}

// compactTools leaves its input alone: the ToolSet's schemas check the calls.
func TestCompactTools_DoesNotChangeInput(t *testing.T) {
	t.Parallel()
	in := []llm.Tool{
		{Name: "find_foods", Description: "long", Schema: json.RawMessage(`{"type":"object","properties":{"limit":{"type":"integer","maximum":200}}}`)},
		{Name: "list_presets", Description: "presets", Schema: json.RawMessage(`{}`)},
		{Name: "confirm", Description: "its own text", Schema: json.RawMessage(`{"type":"object"}`)},
	}
	out := compactTools(in)
	require.Len(t, out, 2)
	assert.NotEqual(t, "long", out[0].Description)
	assert.Equal(t, "its own text", out[1].Description)
	assert.Equal(t, "long", in[0].Description)
	assert.Contains(t, string(in[0].Schema), "maximum")
}
