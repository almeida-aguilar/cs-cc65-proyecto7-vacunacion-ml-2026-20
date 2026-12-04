//go:build unix

package main

import (
	"syscall"
	"time"
)

// tiempoCPUProceso devuelve el tiempo de CPU (usuario + sistema) consumido
// por el proceso, según getrusage(RUSAGE_SELF).
func tiempoCPUProceso() (time.Duration, bool) {
	var uso syscall.Rusage
	if err := syscall.Getrusage(syscall.RUSAGE_SELF, &uso); err != nil {
		return 0, false
	}
	return time.Duration(uso.Utime.Nano() + uso.Stime.Nano()), true
}
