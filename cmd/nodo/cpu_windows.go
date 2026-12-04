//go:build windows

package main

import (
	"syscall"
	"time"
)

// tiempoCPUProceso devuelve el tiempo de CPU (núcleo + usuario) consumido por
// el proceso, según GetProcessTimes. Los FILETIME cuentan intervalos de 100 ns.
func tiempoCPUProceso() (time.Duration, bool) {
	proceso, err := syscall.GetCurrentProcess()
	if err != nil {
		return 0, false
	}
	var creacion, salida, nucleo, usuario syscall.Filetime
	if err := syscall.GetProcessTimes(proceso, &creacion, &salida, &nucleo, &usuario); err != nil {
		return 0, false
	}
	cienNs := func(ft syscall.Filetime) int64 { return int64(ft.HighDateTime)<<32 | int64(ft.LowDateTime) }
	return time.Duration((cienNs(nucleo) + cienNs(usuario)) * 100), true
}
