// Package schema writes the node's messages as JSON exactly as packages/contracts (Zod) writes the
// same values, which is what today's clients read (DIW-954). proto3's JSON mapping differs in two
// ways, both declared per field in the schema with app.options.v1.json:
//
//   - a field Zod writes as `null` when unset (`.nullable()`) is written as `null`, not left out;
//   - a list or map Zod leaves out when it has none (`.optional()`) is left out, not written empty.
//
// Every other unset field with presence is left out, and every field without presence is written,
// zero or not. Reading needs nothing: protojson reads `null` as unset.
package schema

import (
	"bytes"
	"encoding/json"

	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"

	optionsv1 "node/internal/gen/app/options/v1"
)

// MarshalJSON writes m as packages/contracts writes the same value.
func MarshalJSON(m proto.Message) ([]byte, error) {
	raw, err := protojson.MarshalOptions{EmitUnpopulated: true}.Marshal(m)
	if err != nil {
		return nil, err
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return nil, err
	}
	shape(m.ProtoReflect(), v)
	return json.Marshal(v)
}

// UnmarshalJSON reads JSON written by packages/contracts or MarshalJSON into m; unknown fields
// are refused.
func UnmarshalJSON(b []byte, m proto.Message) error {
	return protojson.Unmarshal(b, m)
}

// jsonOptions are a field's app.options.v1.json options; empty when it has none.
func jsonOptions(fd protoreflect.FieldDescriptor) *optionsv1.JsonField {
	opts, ok := fd.Options().(*descriptorpb.FieldOptions)
	if !ok || opts == nil {
		return &optionsv1.JsonField{}
	}
	o, _ := proto.GetExtension(opts, optionsv1.E_Json).(*optionsv1.JsonField)
	if o == nil {
		return &optionsv1.JsonField{}
	}
	return o
}

// shape changes v, the EmitUnpopulated JSON of m, to the contracts' form.
func shape(m protoreflect.Message, v any) {
	obj, ok := v.(map[string]any)
	if !ok || m.Descriptor().FullName().Parent() == "google.protobuf" {
		return // a well-known type (Struct, Value) is already plain JSON
	}
	fields := m.Descriptor().Fields()
	for i := range fields.Len() {
		fd := fields.Get(i)
		key := fd.JSONName()
		opts := jsonOptions(fd)
		switch {
		case fd.IsList():
			shapeList(m.Get(fd).List(), fd, obj, key, opts)
		case fd.IsMap():
			shapeMap(m.Get(fd).Map(), fd, obj, key, opts)
		case fd.HasPresence() && !m.Has(fd):
			if opts.GetNullable() {
				obj[key] = nil
			} else {
				delete(obj, key)
			}
		case fd.Message() != nil:
			shape(m.Get(fd).Message(), obj[key])
		}
	}
}

func shapeList(l protoreflect.List, fd protoreflect.FieldDescriptor, obj map[string]any, key string, opts *optionsv1.JsonField) {
	if l.Len() == 0 && opts.GetOmitEmpty() {
		delete(obj, key)
		return
	}
	items, ok := obj[key].([]any)
	if fd.Message() == nil || !ok {
		return
	}
	for j := range l.Len() {
		shape(l.Get(j).Message(), items[j])
	}
}

func shapeMap(mp protoreflect.Map, fd protoreflect.FieldDescriptor, obj map[string]any, key string, opts *optionsv1.JsonField) {
	if mp.Len() == 0 && opts.GetOmitEmpty() {
		delete(obj, key)
		return
	}
	values, ok := obj[key].(map[string]any)
	if fd.MapValue().Message() == nil || !ok {
		return
	}
	mp.Range(func(k protoreflect.MapKey, val protoreflect.Value) bool {
		shape(val.Message(), values[k.String()])
		return true
	})
}
