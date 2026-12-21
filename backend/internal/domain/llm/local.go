package llm

import (
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os"
)

// ProviderOllama is the local Ollama server (Cumin Kitchen). It speaks the
// OpenAI chat completions API, needs no key and must stay on loopback.
const ProviderOllama = "ollama"

// DefaultOllamaURL is where Ollama listens on the Mac mini.
const DefaultOllamaURL = "http://127.0.0.1:11434"

// Keyless reports whether a provider runs without an API key.
func Keyless(provider string) bool {
	return provider == "fake" || provider == ProviderOllama
}

// OllamaURL returns PLANTRY_OLLAMA_URL or the default. Only loopback hosts
// are accepted, so recipes and plans never leave the machine.
func OllamaURL() (string, error) {
	raw := os.Getenv("PLANTRY_OLLAMA_URL")
	if raw == "" {
		return DefaultOllamaURL, nil
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "http" || u.Host == "" {
		return "", fmt.Errorf("PLANTRY_OLLAMA_URL invalid: %q", raw)
	}
	host := u.Hostname()
	if ip := net.ParseIP(host); host != "localhost" && (ip == nil || !ip.IsLoopback()) {
		return "", fmt.Errorf("PLANTRY_OLLAMA_URL must be a loopback address: %q", raw)
	}
	return u.Scheme + "://" + u.Host, nil
}

// RefuseRedirect is the CheckRedirect of every Ollama request: the local
// server never redirects, and following one could send household data off
// the machine. The 3xx response is returned as is (callers treat it as an
// error).
func RefuseRedirect(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }

// NewOllamaHTTPClient is NewHTTPClient without redirects (RefuseRedirect).
func NewOllamaHTTPClient() *http.Client {
	c := NewHTTPClient()
	c.CheckRedirect = RefuseRedirect
	return c
}
