// Package mcp serves the node's schema as MCP tools on standard input and output
// (DIW-972, ADR-0025 point 6). Each unary method is one tool, named as the command
// line names it. Listing uses the method's access rule. A call is the API call, so the
// same access rule and the same policy gate apply. Streams are not tools.
//
// ADR-0019 names browser, office and connector capabilities. Those are tools only when
// the schema has a unary method whose command name is the reserved one. This package
// does not invent a second contract for them.
package mcp
