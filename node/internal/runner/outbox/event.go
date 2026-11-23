package outbox

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"

	"buf.build/go/protovalidate"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
)

// Entry is one run event as the outbox keeps it: the JSON line, written as packages/contracts
// writes it, with the fields the outbox needs read out.
type Entry struct {
	Seq  int64
	Type string
	JSON []byte
}

// lineBytes is the room an entry takes in the file, and in the caps that measure it.
func (e Entry) lineBytes() int64 { return int64(len(e.JSON)) + 1 }

var validator = sync.OnceValues(func() (protovalidate.Validator, error) { return protovalidate.New() })

// Encode checks ev against the schema's variant for its type and returns it as an Entry.
func Encode(ev *domainv1.RunEvent) (Entry, error) {
	line, err := schema.MarshalJSON(ev)
	if err != nil {
		return Entry{}, err
	}
	return decode(line)
}

// decode reads a line into the typed variant of its type and applies the schema's rules, which is
// what RunEvent.parse does in the TypeScript runner.
func decode(line []byte) (Entry, error) {
	var head struct {
		Seq  float64 `json:"seq"`
		Type string  `json:"type"`
	}
	if err := json.Unmarshal(line, &head); err != nil {
		return Entry{}, err
	}
	variant, err := protoregistry.GlobalTypes.FindMessageByName(protoreflect.FullName("app.domain.v1.RunEvent" + pascal(head.Type)))
	if err != nil {
		return Entry{}, fmt.Errorf("unknown run event type %q", head.Type)
	}
	m := variant.New().Interface()
	if err := schema.UnmarshalJSON(line, m); err != nil {
		return Entry{}, err
	}
	v, err := validator()
	if err != nil {
		return Entry{}, err
	}
	if err := v.Validate(m); err != nil {
		return Entry{}, err
	}
	if head.Seq != float64(int64(head.Seq)) {
		return Entry{}, errors.New("seq is not a whole number")
	}
	return Entry{Seq: int64(head.Seq), Type: head.Type, JSON: line}, nil
}

// pascal is a type's variant name: "tool_call" is ToolCall.
func pascal(typ string) string {
	var b strings.Builder
	for _, part := range strings.Split(typ, "_") {
		if part != "" {
			b.WriteString(strings.ToUpper(part[:1]) + part[1:])
		}
	}
	return b.String()
}
