package store

import (
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

// catalogQueries describe a database's public schema, one line per object, in a fixed order:
// tables, columns (type, nullability, default, identity), constraints, indexes, triggers,
// functions and sequences.
var catalogQueries = []string{
	`SELECT 'table ' || table_name FROM information_schema.tables
	 WHERE table_schema = 'public' ORDER BY 1`,
	`SELECT 'column ' || table_name || '.' || column_name || ' ' || data_type || '/' || udt_name ||
	   ' nullable=' || is_nullable || ' default=' || coalesce(column_default, '') ||
	   ' identity=' || is_identity || coalesce('/' || identity_generation, '')
	 FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1`,
	`SELECT 'constraint ' || c.conrelid::regclass::text || ' ' || c.conname || ' ' || pg_get_constraintdef(c.oid)
	 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
	 WHERE n.nspname = 'public' ORDER BY 1`,
	`SELECT 'index ' || indexname || ' ' || indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1`,
	`SELECT 'trigger ' || t.tgrelid::regclass::text || ' ' || t.tgname || ' ' || pg_get_triggerdef(t.oid)
	 FROM pg_trigger t JOIN pg_class r ON r.oid = t.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace
	 WHERE n.nspname = 'public' AND NOT t.tgisinternal ORDER BY 1`,
	`SELECT 'function ' || p.proname || ' ' || pg_get_functiondef(p.oid)
	 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' ORDER BY 1`,
	`SELECT 'sequence ' || sequence_name || ' ' || data_type || ' ' || start_value || ' ' || minimum_value ||
	   ' ' || maximum_value || ' ' || increment FROM information_schema.sequences
	 WHERE sequence_schema = 'public' ORDER BY 1`,
}

// catalog is the description of conn's public schema.
func catalog(t *testing.T, conn *pgx.Conn) []string {
	t.Helper()
	var lines []string
	for _, q := range catalogQueries {
		rows, err := conn.Query(t.Context(), q)
		if err != nil {
			t.Fatal(err)
		}
		got, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			t.Fatal(err)
		}
		lines = append(lines, got...)
	}
	return lines
}

// without drops every line about one of the named tables or functions.
func without(lines []string, names ...string) []string {
	return slices.DeleteFunc(slices.Clone(lines), func(line string) bool {
		for _, n := range names {
			if strings.Contains(line, " "+n+" ") || strings.Contains(line, " "+n+".") ||
				strings.Contains(line, " "+n+"(") || strings.HasSuffix(line, " "+n) ||
				strings.Contains(line, "ON public."+n+" ") || strings.Contains(line, `"`+n+`"`) {
				return true
			}
		}
		return false
	})
}

// difference lists the lines only in a and only in b.
func difference(a, b []string) (onlyA, onlyB []string) {
	for _, l := range a {
		if !slices.Contains(b, l) {
			onlyA = append(onlyA, l)
		}
	}
	for _, l := range b {
		if !slices.Contains(a, l) {
			onlyB = append(onlyB, l)
		}
	}
	return onlyA, onlyB
}
