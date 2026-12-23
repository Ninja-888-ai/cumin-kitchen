package handlers

import (
	"net/http"
	"sync"
	"time"
)

// keepAliveEvery is how often a slow JSON answer sends a space. Safari on
// iOS gives up on a request that stays silent for 60 seconds.
const keepAliveEvery = 20 * time.Second

// keepAliveWriteTimeout bounds each write of a kept-alive answer, past the
// server's own write timeout.
const keepAliveWriteTimeout = 30 * time.Second

// keepAliveWriter answers a slow request with JSON. While the handler works
// it sends a space every interval, which JSON allows before a value. The
// first space commits status 200, so a later error arrives in the body only
// (message_key and status); the client must look for it there.
type keepAliveWriter struct {
	http.ResponseWriter
	rc      *http.ResponseController
	started bool // a space went out: the status is committed
	stop    chan struct{}
	done    chan struct{}
	once    sync.Once
}

// keepAlive starts the spaces. The handler must call Stop before it writes
// (and on every way out, so defer it as well).
func keepAlive(w http.ResponseWriter, every time.Duration) *keepAliveWriter {
	k := &keepAliveWriter{
		ResponseWriter: w, rc: http.NewResponseController(w),
		stop: make(chan struct{}), done: make(chan struct{}),
	}
	go func() {
		defer close(k.done)
		tick := time.NewTicker(every)
		defer tick.Stop()
		for {
			select {
			case <-k.stop:
				return
			case <-tick.C:
			}
			_ = k.rc.SetWriteDeadline(time.Now().Add(keepAliveWriteTimeout))
			if !k.started {
				k.started = true
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusOK)
			}
			if _, err := w.Write([]byte(" ")); err != nil {
				return
			}
			_ = k.rc.Flush()
		}
	}()
	return k
}

// Stop ends the spaces and waits for the last one, so the handler is the
// only writer afterwards.
func (k *keepAliveWriter) Stop() {
	k.once.Do(func() {
		close(k.stop)
		<-k.done
		_ = k.rc.SetWriteDeadline(time.Now().Add(keepAliveWriteTimeout))
	})
}

// WriteHeader sends the status unless a space already committed it.
func (k *keepAliveWriter) WriteHeader(status int) {
	if !k.started {
		k.ResponseWriter.WriteHeader(status)
	}
}

// Unwrap lets the request outcome and the response controller reach the
// wrapped writer.
func (k *keepAliveWriter) Unwrap() http.ResponseWriter { return k.ResponseWriter }
