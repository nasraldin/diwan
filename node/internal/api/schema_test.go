package api

import (
	"slices"
	"testing"

	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protodesc"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"
	"google.golang.org/protobuf/types/descriptorpb"

	_ "node/internal/gen/app/system/v1" // registers the schema's files
)

// schemaFiles are the files of the node's schema registered by the generated Go code.
func schemaFiles() []protoreflect.FileDescriptor {
	var files []protoreflect.FileDescriptor
	protoregistry.GlobalFiles.RangeFiles(func(f protoreflect.FileDescriptor) bool {
		files = append(files, f)
		return true
	})
	return files
}

func TestEveryStringFieldOfTheSchemaHasAValidationRule(t *testing.T) {
	if missing := MissingStringRules(schemaFiles()); len(missing) > 0 {
		t.Fatalf("string fields with no (buf.validate.field).string rule: %v", missing)
	}
}

func TestTheSchemaIsRegistered(t *testing.T) {
	found := false
	for _, f := range schemaFiles() {
		found = found || f.Path() == "app/system/v1/system.proto"
	}
	if !found {
		t.Fatal("app/system/v1/system.proto is not registered: the generated code is not linked")
	}
}

// A schema file with a string field and no rule is reported, by its full name.
func TestAStringFieldWithNoRuleIsReported(t *testing.T) {
	fd, err := protodesc.NewFile(&descriptorpb.FileDescriptorProto{
		Name:    proto.String("app/example/v1/example.proto"),
		Package: proto.String("app.example.v1"),
		Syntax:  proto.String("proto3"),
		MessageType: []*descriptorpb.DescriptorProto{{
			Name: proto.String("Example"),
			Field: []*descriptorpb.FieldDescriptorProto{
				{Name: proto.String("name"), Number: proto.Int32(1), Type: descriptorpb.FieldDescriptorProto_TYPE_STRING.Enum(), Label: descriptorpb.FieldDescriptorProto_LABEL_OPTIONAL.Enum(), JsonName: proto.String("name")},
				{Name: proto.String("tags"), Number: proto.Int32(2), Type: descriptorpb.FieldDescriptorProto_TYPE_STRING.Enum(), Label: descriptorpb.FieldDescriptorProto_LABEL_REPEATED.Enum(), JsonName: proto.String("tags")},
				{Name: proto.String("count"), Number: proto.Int32(3), Type: descriptorpb.FieldDescriptorProto_TYPE_INT32.Enum(), Label: descriptorpb.FieldDescriptorProto_LABEL_OPTIONAL.Enum(), JsonName: proto.String("count")},
			},
		}},
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	got := MissingStringRules([]protoreflect.FileDescriptor{fd})
	want := []string{"app.example.v1.Example.name", "app.example.v1.Example.tags"}
	if !slices.Equal(got, want) {
		t.Fatalf("MissingStringRules = %v, want %v", got, want)
	}
}
