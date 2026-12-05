package channel

import (
	"encoding/json"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
)

// decodeRunnerTools reads tools as packages/contracts writes them (camelCase signedIn).
// encoding/json on the generated protobuf structs only accepts snake_case signed_in, which
// left SignedIn false while Status was signed_in and made RunnerList.parse fail on the page.
// Falls back to encoding/json so snake_case fixtures and older senders still work.
func decodeRunnerTools(raw []json.RawMessage) ([]*domainv1.RunnerTool, error) {
	if raw == nil {
		return []*domainv1.RunnerTool{}, nil
	}
	out := make([]*domainv1.RunnerTool, 0, len(raw))
	for _, item := range raw {
		tool := &domainv1.RunnerTool{}
		if err := schema.UnmarshalJSON(item, tool); err != nil {
			if err2 := json.Unmarshal(item, tool); err2 != nil {
				return nil, err
			}
		}
		// Keep the contracts' refine: signedIn matches status, even if a sender omits one.
		tool.SignedIn = tool.Status == "signed_in"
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
			if err2 := json.Unmarshal(item, adapter); err2 != nil {
				return nil, err
			}
		}
		out = append(out, adapter)
	}
	return out, nil
}
