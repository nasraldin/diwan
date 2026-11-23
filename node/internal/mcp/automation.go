package mcp

// automationToolNames are the command names reserved for the capabilities ADR-0019 names.
// A name is a tool only when the schema has a unary method with that command name, which
// is what the command line would call these methods:
//
//	BrowserService.Playwright       browser.playwright
//	BrowserService.EgoLite          browser.ego-lite
//	OfficeService.LibreOffice       office.libre-office
//	ConnectorService.ReadOnly       connector.read-only
//	ConnectorService.ExternalManaged connector.external-managed
//	ConnectorService.Collaborative  connector.collaborative
//	ConnectorService.PlatformManaged connector.platform-managed
//	ConnectorService.Migrated       connector.migrated
//
// Platform-managed is the mode in which this installation owns the work. The schema does
// not define these methods yet, so none of the names are listed.
var automationToolNames = []string{
	"browser.playwright",
	"browser.ego-lite",
	"office.libre-office",
	"connector.read-only",
	"connector.external-managed",
	"connector.collaborative",
	"connector.platform-managed",
	"connector.migrated",
}
