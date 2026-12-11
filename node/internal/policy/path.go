package policy

import (
	"regexp"
	"strconv"
	"strings"
	"unicode"
)

// NormaliseRepoPath is a repository-relative path in one canonical form. Empty when the path is
// absolute, a drive or UNC path, escapes the repository root, or names no file.
func NormaliseRepoPath(path string) (string, bool) {
	slashed := strings.ReplaceAll(path, `\`, `/`)
	if strings.HasPrefix(slashed, "/") || driveOrUNC(slashed) || strings.Contains(slashed, "\x00") {
		return "", false
	}
	var segments []string
	for _, segment := range strings.Split(slashed, "/") {
		switch segment {
		case "", ".":
			continue
		case "..":
			if len(segments) == 0 {
				return "", false
			}
			segments = segments[:len(segments)-1]
		default:
			segments = append(segments, segment)
		}
	}
	if len(segments) == 0 || driveOrUNC(segments[0]) {
		return "", false
	}
	return strings.Join(segments, "/"), true
}

func driveOrUNC(path string) bool {
	if len(path) >= 2 && unicode.IsLetter(rune(path[0])) && path[1] == ':' {
		return true
	}
	return false
}

// HasControlCharacter reports a C0 control character or DEL.
func HasControlCharacter(text string) bool {
	for _, r := range text {
		if r < 0x20 || r == 0x7f {
			return true
		}
	}
	return false
}

// GlobToRegExpSource is a glob as a regular-expression source (without anchors).
func GlobToRegExpSource(glob string) string {
	var source strings.Builder
	for index := 0; index < len(glob); index++ {
		char := glob[index]
		switch char {
		case '*':
			if index+1 < len(glob) && glob[index+1] == '*' {
				segmentStart := index == 0 || glob[index-1] == '/'
				if segmentStart && index+2 < len(glob) && glob[index+2] == '/' {
					source.WriteString(`(?:[\s\S]*/)?`)
					index += 2
				} else {
					source.WriteString(`[\s\S]*`)
					index++
				}
			} else {
				source.WriteString(`[^/]*`)
			}
		case '?':
			source.WriteString(`[^/]`)
		default:
			source.WriteString(regexp.QuoteMeta(string(char)))
		}
	}
	return source.String()
}

func testGlob(glob, path, flags string) bool {
	source := "^" + GlobToRegExpSource(glob) + "$"
	var re *regexp.Regexp
	var err error
	if flags == "i" {
		re, err = regexp.Compile("(?i)" + source)
	} else {
		re, err = regexp.Compile(source)
	}
	if err != nil {
		return false
	}
	if re.MatchString(path) {
		return true
	}
	if strings.Contains(glob, "/") {
		return false
	}
	base := path
	if i := strings.LastIndex(path, "/"); i >= 0 {
		base = path[i+1:]
	}
	return re.MatchString(base)
}

// Match is yes / no / unknown for a condition fact.
type Match string

const (
	MatchYes     Match = "yes"
	MatchNo      Match = "no"
	MatchUnknown Match = "unknown"
)

// PathMatches whether path matches glob after both are normalised.
func PathMatches(glob, path string) Match {
	normalPath, ok := NormaliseRepoPath(path)
	if !ok {
		return MatchUnknown
	}
	normalGlob, ok := NormaliseRepoPath(glob)
	if !ok {
		normalGlob = glob
	}
	if testGlob(normalGlob, normalPath, "") {
		return MatchYes
	}
	if testGlob(normalGlob, normalPath, "i") {
		return MatchUnknown
	}
	return MatchNo
}

var comparisonRE = regexp.MustCompile(`^(<=|>=|<|>|=)?(\d+(?:\.\d+)?)$`)

// Compares whether value satisfies a comparison written as in config: `<50`, `>=3`, `10`.
func Compares(comparison string, value float64) bool {
	parsed := comparisonRE.FindStringSubmatch(comparison)
	if parsed == nil {
		return false
	}
	limit, err := strconv.ParseFloat(parsed[2], 64)
	if err != nil {
		return false
	}
	operator := parsed[1]
	if operator == "" {
		operator = "="
	}
	switch operator {
	case "<":
		return value < limit
	case "<=":
		return value <= limit
	case ">":
		return value > limit
	case ">=":
		return value >= limit
	default:
		return value == limit
	}
}
