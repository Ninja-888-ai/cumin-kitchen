package llm

import "testing"

func TestOllamaURL(t *testing.T) {
	for _, tc := range []struct {
		env, want string
		ok        bool
	}{
		{"", DefaultOllamaURL, true},
		{"http://127.0.0.1:11500", "http://127.0.0.1:11500", true},
		{"http://localhost:11434/", "http://localhost:11434", true},
		{"http://192.168.1.5:11434", "", false},
		{"https://ollama.example.com", "", false},
	} {
		t.Setenv("PLANTRY_OLLAMA_URL", tc.env)
		got, err := OllamaURL()
		if (err == nil) != tc.ok || got != tc.want {
			t.Errorf("%q: got %q, %v", tc.env, got, err)
		}
	}
	if !Keyless("ollama") || !Keyless("fake") || Keyless("openai") {
		t.Error("Keyless")
	}
}
