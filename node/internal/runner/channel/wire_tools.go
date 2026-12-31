package channel

import (
	"encoding/json"
	"errors"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
)

// Use the same strict protobuf decoder for all inventory frames.
func decodeRunnerTools(raw []json.RawMessage) ([]*domainv1.RunnerTool, error) {
	if raw == nil {
		return []*domainv1.RunnerTool{}, nil
	}
	out := make([]*domainv1.RunnerTool, 0, len(raw))
	for _, item := range raw {
		tool := &domainv1.RunnerTool{}
		if err := schema.UnmarshalJSON(item, tool); err != nil {
			return nil, err
		}
		if tool.SignedIn != (tool.Status == "signed_in") {
			return nil, errors.New("inconsistent tool sign-in status")
		}
		out = append(out, tool)
	}
	return out, nil
}

func decodeRunnerAdapters(raw []json.RawMessage) ([]*domainv1.RunnerAdapter, error) {
	if raw == nil {
		return []*domainv1.RunnerAdapter{}, nil
	}
	out := make([]*domainv1.RunnerAdapter, 0, len(raw))
	for _, item := range raw {
		adapter := &domainv1.RunnerAdapter{}
		if err := schema.UnmarshalJSON(item, adapter); err != nil {
			return nil, err
		}
		out = append(out, adapter)
	}
	return out, nil
}
