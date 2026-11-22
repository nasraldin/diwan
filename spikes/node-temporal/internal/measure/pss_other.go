//go:build !linux

package measure

// pss is not available outside Linux; the report then has resident sizes only.
func pss(int32) uint64 { return 0 }
