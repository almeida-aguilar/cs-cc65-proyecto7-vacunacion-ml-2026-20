//go:build !unix && !windows

package main

import "time"

// tiempoCPUProceso no está disponible en esta plataforma: cpu_pct queda en 0.
func tiempoCPUProceso() (time.Duration, bool) { return 0, false }
