package api

import (
	"strings"

	validatepb "buf.build/gen/go/bufbuild/protovalidate/protocolbuffers/go/buf/validate"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"
)

// SchemaPackage is the prefix of every package of the node's schema (proto/app/...).
const SchemaPackage = "app."

// MissingStringRules lists every string field, in the schema's messages, that declares no
// validation rule (ADR-0025 point 7: rules are declared in the schema, so a string without one
// would reach a handler unbounded). Repeated strings need a rule on their items; map values too.
func MissingStringRules(files []protoreflect.FileDescriptor) []string {
	var missing []string
	for _, f := range files {
		if !strings.HasPrefix(string(f.Package()), SchemaPackage) {
			continue
		}
		missing = appendMissing(missing, f.Messages())
	}
	return missing
}

func appendMissing(missing []string, messages protoreflect.MessageDescriptors) []string {
	for i := range messages.Len() {
		m := messages.Get(i)
		if m.IsMapEntry() {
			continue
		}
		fields := m.Fields()
		for j := range fields.Len() {
			if f := fields.Get(j); isString(f) && !hasStringRule(f) {
				missing = append(missing, string(f.FullName()))
			}
		}
		missing = appendMissing(missing, m.Messages())
	}
	return missing
}

// isString is true for a string field, a repeated string, or a map with string keys or values.
func isString(f protoreflect.FieldDescriptor) bool {
	if f.IsMap() {
		return f.MapKey().Kind() == protoreflect.StringKind || f.MapValue().Kind() == protoreflect.StringKind
	}
	return f.Kind() == protoreflect.StringKind
}

func hasStringRule(f protoreflect.FieldDescriptor) bool {
	opts, ok := f.Options().(*descriptorpb.FieldOptions)
	if !ok || opts == nil || !proto.HasExtension(opts, validatepb.E_Field) {
		return false
	}
	rules, _ := proto.GetExtension(opts, validatepb.E_Field).(*validatepb.FieldRules)
	switch {
	case f.IsMap():
		m := rules.GetMap()
		keyOK := f.MapKey().Kind() != protoreflect.StringKind || m.GetKeys().GetString() != nil
		valueOK := f.MapValue().Kind() != protoreflect.StringKind || m.GetValues().GetString() != nil
		return keyOK && valueOK
	case f.IsList():
		return rules.GetRepeated().GetItems().GetString() != nil
	default:
		return rules.GetString() != nil
	}
}
