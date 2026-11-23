package runs

import (
	"regexp"
	"strings"

	"golang.org/x/text/unicode/norm"
)

// slugMax is the most characters a folder-safe slug keeps.
const slugMax = 40

var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

// Slugify is a folder-safe slug of text: lower-case letters, digits and hyphens, at most 40
// long. fallback is used when text has none of those.
func Slugify(text, fallback string) string {
	slug := nonAlnum.ReplaceAllString(strings.ToLower(norm.NFKD.String(text)), "-")
	slug = strings.Trim(slug, "-")
	if len(slug) > slugMax {
		slug = strings.TrimRight(slug[:slugMax], "-")
	}
	if slug == "" || !startsWithAlnum(slug[0]) {
		return fallback
	}
	return slug
}

func startsWithAlnum(b byte) bool {
	return b >= '0' && b <= '9' || b >= 'a' && b <= 'z'
}
