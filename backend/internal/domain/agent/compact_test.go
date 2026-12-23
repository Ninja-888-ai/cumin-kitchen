package agent_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/fake"
	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite"
	"github.com/jaltszeimer/plantry/backend/internal/domain/agent"
	"github.com/jaltszeimer/plantry/backend/internal/domain/llm"
	"github.com/jaltszeimer/plantry/backend/internal/domain/profile"
	"github.com/jaltszeimer/plantry/backend/internal/domain/settings"
	"github.com/jaltszeimer/plantry/backend/internal/testhelper/testsvc"
)

// sentBy runs one chat turn with the given provider setting and returns the
// request the provider got and the run's prompt version.
func sentBy(t *testing.T, provider string) (llm.Request, string) {
	t.Helper()
	e := newPlanToolEnv(t)
	set := testsvc.Settings(e.db)
	if provider != "" {
		require.NoError(t, set.Set(context.Background(), settings.KeyAIProvider, provider))
	}
	client := fake.NewFromScript(&fake.Script{Turns: []fake.Turn{endTurn(fake.ScriptedUsage{})}})
	svc := agent.NewService(sqlite.NewAIRepo(e.db), &scriptResolver{clients: []llm.Client{client}}, e.ts,
		profile.NewService(sqlite.NewProfileRepo(e.db)), set, planContext(e.db), time.Now).WithRecorder(e.rec)
	_, err := chatReq(context.Background(), svc, agent.ChatRequest{UserText: "Different side on Tuesday", Today: planToday, Start: planStart}, nil)
	require.NoError(t, err)
	require.Len(t, client.Requests(), 1)
	var version string
	require.NoError(t, e.db.QueryRow(`SELECT prompt_version FROM ai_runs WHERE kind = 'chat' ORDER BY id DESC LIMIT 1`).Scan(&version))
	return client.Requests()[0], version
}

func toolBytes(tools []llm.Tool) (n int) {
	for _, t := range tools {
		n += len(t.Name) + len(t.Description) + len(t.Schema)
	}
	return n
}

// A local model reads the whole request at every step, so it gets the short
// tool texts; a hosted model still gets the full ones.
func TestChat_LocalModelGetsCompactRequest(t *testing.T) {
	t.Parallel()
	full, fullVersion := sentBy(t, "anthropic")
	local, localVersion := sentBy(t, llm.ProviderOllama)

	assert.Equal(t, agent.PromptVersion, fullVersion)
	assert.NotEqual(t, fullVersion, localVersion, "the run log tells the two prompts apart")
	assert.Less(t, toolBytes(local.Tools)*100, toolBytes(full.Tools)*40, "local %d, full %d bytes", toolBytes(local.Tools), toolBytes(full.Tools))

	names := map[string]bool{}
	for _, tool := range local.Tools {
		names[tool.Name] = true
		assert.True(t, json.Valid(tool.Schema), tool.Name)
		assert.NotContains(t, string(tool.Schema), "preset_id", tool.Name)
	}
	for _, want := range []string{"find_foods", "get_plan", "apply_changes", "find_alternatives", "find_ways", "confirm", "unlock", "regenerate", "undo_last_change"} {
		assert.True(t, names[want], "%s stays", want)
	}
	assert.False(t, names["edit_recipe"])
	assert.False(t, names["apply_preset"])

	assert.Contains(t, full.System, "\nPresets:\n")
	assert.NotContains(t, local.System, "\nPresets:\n")
	assert.NotContains(t, local.System, "apply_preset")
	assert.Contains(t, local.System, "means that day's dinner")
	assert.Contains(t, local.System, "record_preference")
	assert.NotContains(t, full.System, "Most important:")
}
