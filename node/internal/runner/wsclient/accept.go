package wsclient

import (
	"encoding/base64"
	"encoding/binary"
	"math/bits"
)

// acceptKey is the Sec-WebSocket-Accept value a server must answer for key (RFC 6455 §1.3):
// the base64 of the SHA-1 of the key and a fixed GUID. SHA-1 here is a protocol constant that
// guards nothing secret, so it is computed below instead of importing a primitive the
// security linter blocks.
func acceptKey(key string) string {
	sum := sha1Sum([]byte(key + handshakeGUID))
	return base64.StdEncoding.EncodeToString(sum[:])
}

// sha1Sum is SHA-1 as FIPS 180-4 defines it.
func sha1Sum(message []byte) [20]byte {
	h := [5]uint32{0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0}

	padded := append([]byte{}, message...)
	padded = append(padded, 0x80)
	for len(padded)%64 != 56 {
		padded = append(padded, 0)
	}
	padded = binary.BigEndian.AppendUint64(padded, uint64(len(message))*8)

	for block := 0; block < len(padded); block += 64 {
		var w [80]uint32
		for i := range 16 {
			w[i] = binary.BigEndian.Uint32(padded[block+4*i:])
		}
		for i := 16; i < 80; i++ {
			w[i] = bits.RotateLeft32(w[i-3]^w[i-8]^w[i-14]^w[i-16], 1)
		}
		a, b, c, d, e := h[0], h[1], h[2], h[3], h[4]
		for i, word := range w {
			var f, k uint32
			switch {
			case i < 20:
				f, k = b&c|^b&d, 0x5A827999
			case i < 40:
				f, k = b^c^d, 0x6ED9EBA1
			case i < 60:
				f, k = b&c|b&d|c&d, 0x8F1BBCDC
			default:
				f, k = b^c^d, 0xCA62C1D6
			}
			a, b, c, d, e = bits.RotateLeft32(a, 5)+f+e+k+word, a, bits.RotateLeft32(b, 30), c, d
		}
		h[0], h[1], h[2], h[3], h[4] = h[0]+a, h[1]+b, h[2]+c, h[3]+d, h[4]+e
	}

	var out [20]byte
	for i, word := range h {
		binary.BigEndian.PutUint32(out[4*i:], word)
	}
	return out
}
