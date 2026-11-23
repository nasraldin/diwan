package mcp

import (
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"

	validatepb "buf.build/gen/go/bufbuild/protovalidate/protocolbuffers/go/buf/validate"
)

func inputSchema(message protoreflect.MessageDescriptor) map[string]any {
	return messageOrKnown(message, map[protoreflect.FullName]bool{}, 0)
}

func messageOrKnown(message protoreflect.MessageDescriptor, seen map[protoreflect.FullName]bool, depth int) map[string]any {
	if message == nil {
		return map[string]any{"type": "object"}
	}
	switch message.FullName() {
	case "google.protobuf.Struct", "google.protobuf.Value":
		return map[string]any{"type": "object"}
	case "google.protobuf.ListValue":
		return map[string]any{"type": "array"}
	case "google.protobuf.Timestamp", "google.protobuf.Duration":
		return map[string]any{"type": "string"}
	default:
		return messageSchema(message, seen, depth)
	}
}

func messageSchema(message protoreflect.MessageDescriptor, seen map[protoreflect.FullName]bool, depth int) map[string]any {
	if depth > 8 || seen[message.FullName()] {
		return map[string]any{"type": "object"}
	}
	seen[message.FullName()] = true
	defer delete(seen, message.FullName())
	properties := map[string]any{}
	var required []string
	fields := message.Fields()
	for i := range fields.Len() {
		field := fields.Get(i)
		properties[field.JSONName()] = fieldSchema(field, seen, depth+1)
		if fieldRequired(field) {
			required = append(required, field.JSONName())
		}
	}
	schema := map[string]any{
		"type":                 "object",
		"properties":           properties,
		"additionalProperties": false,
	}
	if len(required) > 0 {
		schema["required"] = required
	}
	return schema
}

func fieldSchema(field protoreflect.FieldDescriptor, seen map[protoreflect.FullName]bool, depth int) map[string]any {
	if field.IsMap() {
		return map[string]any{"type": "object", "additionalProperties": valueSchema(field.MapValue(), seen, depth)}
	}
	if field.IsList() {
		return map[string]any{"type": "array", "items": valueSchema(field, seen, depth)}
	}
	return valueSchema(field, seen, depth)
}

func valueSchema(field protoreflect.FieldDescriptor, seen map[protoreflect.FullName]bool, depth int) map[string]any {
	switch field.Kind() {
	case protoreflect.MessageKind, protoreflect.GroupKind:
		return messageOrKnown(field.Message(), seen, depth)
	case protoreflect.EnumKind:
		return enumSchema(field.Enum())
	default:
		return scalarSchema(field.Kind(), fieldRules(field))
	}
}

func enumSchema(enum protoreflect.EnumDescriptor) map[string]any {
	names := make([]string, 0, enum.Values().Len())
	for i := range enum.Values().Len() {
		names = append(names, string(enum.Values().Get(i).Name()))
	}
	return map[string]any{"type": "string", "enum": names}
}

func scalarSchema(kind protoreflect.Kind, rules *validatepb.FieldRules) map[string]any {
	out := kindSchema(kind)
	if kind != protoreflect.StringKind || rules.GetString() == nil {
		return out
	}
	text := rules.GetString()
	if text.GetMinLen() > 0 {
		out["minLength"] = text.GetMinLen()
	}
	if text.GetMaxLen() > 0 {
		out["maxLength"] = text.GetMaxLen()
	}
	if len(text.GetIn()) > 0 {
		out["enum"] = text.GetIn()
	}
	return out
}

func kindSchema(kind protoreflect.Kind) map[string]any {
	if typ := numberSchema(kind); typ != "" {
		return map[string]any{"type": typ}
	}
	switch kind {
	case protoreflect.BoolKind:
		return map[string]any{"type": "boolean"}
	case protoreflect.StringKind:
		return map[string]any{"type": "string"}
	case protoreflect.BytesKind:
		return map[string]any{"type": "string", "contentEncoding": "base64"}
	default:
		return map[string]any{}
	}
}

func numberSchema(kind protoreflect.Kind) string {
	switch kind {
	case protoreflect.FloatKind, protoreflect.DoubleKind:
		return "number"
	case protoreflect.Int32Kind, protoreflect.Sint32Kind, protoreflect.Sfixed32Kind,
		protoreflect.Int64Kind, protoreflect.Sint64Kind, protoreflect.Sfixed64Kind,
		protoreflect.Uint32Kind, protoreflect.Fixed32Kind, protoreflect.Uint64Kind, protoreflect.Fixed64Kind:
		return "integer"
	default:
		return ""
	}
}

func fieldRequired(field protoreflect.FieldDescriptor) bool {
	rules := fieldRules(field)
	if rules.GetRequired() {
		return true
	}
	text := rules.GetString()
	return field.Kind() == protoreflect.StringKind && !field.IsList() && (text.GetMinLen() > 0 || text.GetUuid())
}

func fieldRules(field protoreflect.FieldDescriptor) *validatepb.FieldRules {
	opts, ok := field.Options().(*descriptorpb.FieldOptions)
	if !ok || opts == nil || !proto.HasExtension(opts, validatepb.E_Field) {
		return nil
	}
	rules, _ := proto.GetExtension(opts, validatepb.E_Field).(*validatepb.FieldRules)
	return rules
}
