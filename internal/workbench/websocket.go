package workbench

import (
	"context"
	"github.com/gorilla/websocket"
	"net/http"
)

func (s *Server) upgrade(w http.ResponseWriter, r *http.Request) (*websocket.Conn, error) {
	return s.upgradeWithBuffers(w, r, 16384, 16384, false)
}

// High-resolution lossless VNC frames regularly span hundreds of kilobytes;
// larger buffers avoid splitting a single Tight update into many tiny frames.
func (s *Server) upgradeDisplay(w http.ResponseWriter, r *http.Request) (*websocket.Conn, error) {
	return s.upgradeWithBuffers(w, r, 64<<10, 256<<10, false)
}

// Compression is opt-in per endpoint; terminal and already encoded display
// streams retain their existing transport and resource limits.
func (s *Server) upgradeWithCompression(w http.ResponseWriter, r *http.Request, compression bool) (*websocket.Conn, error) {
	return s.upgradeWithBuffers(w, r, 16384, 16384, compression)
}

func (s *Server) upgradeWithBuffers(w http.ResponseWriter, r *http.Request, readBuf, writeBuf int, compression bool) (*websocket.Conn, error) {
	up := websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return r.Header.Get("Origin") == s.origin }, ReadBufferSize: readBuf, WriteBufferSize: writeBuf, EnableCompression: compression}
	ws, err := up.Upgrade(w, r, nil)
	if err == nil {
		context.AfterFunc(r.Context(), func() { _ = ws.Close() })
	}
	return ws, err
}
