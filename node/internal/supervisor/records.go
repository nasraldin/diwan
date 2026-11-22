package supervisor

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// RecordFormat is the version of the process record files (docs/platform/system-processes.md
// §"Process records" describes them; the command line reads them offline).
const RecordFormat = 1

// Record is what the supervisor writes for each program it starts, in the data folder's run/
// folder as `<service>.<pid>.json`: the program's identity and the service it belongs to.
type Record struct {
	Format  int    `json:"format"`
	Service string `json:"service"`
	Identity
}

// valid reports whether r is a complete record of the current format: never without a start
// time or a command line.
func (r Record) valid() bool {
	return r.Format == RecordFormat && r.Service != "" && r.PID > 0 && r.StartedAt > 0 && len(r.Command) > 0
}

var temporaryRecord = regexp.MustCompile(`^(.+)\.[0-9]+\.tmp$`)

func isRecordName(file, service string) bool {
	return file == service+".json" || (strings.HasPrefix(file, service+".") && strings.HasSuffix(file, ".json"))
}

func isTemporaryRecordName(file, service string) bool {
	m := temporaryRecord.FindStringSubmatch(file)
	return m != nil && isRecordName(m[1], service)
}

// WriteRecord publishes service's record of id in dir, atomically and readable by its owner
// only. It returns the record's path.
func WriteRecord(dir, service string, id Identity) (string, error) {
	data, err := json.MarshalIndent(Record{Format: RecordFormat, Service: service, Identity: id}, "", "  ")
	if err != nil {
		return "", err
	}
	name := fmt.Sprintf("%s.%d.json", service, id.PID)
	if err := writeFileAtomic(dir, name, append(data, '\n')); err != nil {
		return "", err
	}
	return filepath.Join(dir, name), nil
}

// ReadRecord reads a record; false when the file is missing or not a complete record.
func ReadRecord(path string) (Record, bool) {
	raw, err := readFileIn(filepath.Dir(path), filepath.Base(path))
	if err != nil {
		return Record{}, false
	}
	var r Record
	if json.Unmarshal(raw, &r) != nil || !r.valid() {
		return Record{}, false
	}
	return r, true
}

// RecordFiles lists the record files of service in dir: regular files only (anything else with
// a record's name, a folder or a link, is not ours to judge).
func RecordFiles(dir, service string) []string {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var files []string
	for _, e := range entries {
		if e.Type().IsRegular() && isRecordName(e.Name(), service) {
			files = append(files, filepath.Join(dir, e.Name()))
		}
	}
	return files
}

// removeStaleTemporaries removes service's temporary record files last changed before before:
// left by a writer killed between writing and renaming. A newer one may be a writer at work.
func removeStaleTemporaries(dir, service string, before time.Time) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if !e.Type().IsRegular() || !isTemporaryRecordName(e.Name(), service) {
			continue
		}
		if info, err := e.Info(); err == nil && info.ModTime().Before(before) {
			_ = removeIn(dir, e.Name())
		}
	}
}

// Found is what Adopt found for a service.
type Found struct {
	// Adopted is the running program the node takes over, when one is exactly what it would
	// start; nil otherwise.
	Adopted *Identity
	// Stopped are the duplicates stopped so that only one copy runs.
	Stopped []int32
}

// Adopt goes through every record of service in dir after the node starts (a restart, or a
// crash of the node). The first program that is still exactly what its record says and exactly
// expected (rebuilt from the argument vector the node would start, never trusted from the file)
// is adopted; any further exact match is a duplicate and is stopped. A record whose program is
// gone, or whose id now runs something else, or that cannot be read, is removed without a
// signal. A record whose program runs but is not what the node would start is kept and never
// signalled. Temporary record files from before this pass are removed.
func Adopt(ctx context.Context, dir, service string, expected []string, steps []Step) Found {
	return goThrough(ctx, dir, service, expected, steps, true)
}

// Reap is Adopt without adopting: every exact match is stopped and its record removed. It is
// for programs that never outlive the step that started them (a first-run initdb). It returns
// the ids it stopped.
func Reap(ctx context.Context, dir, service string, expected []string, steps []Step) []int32 {
	return goThrough(ctx, dir, service, expected, steps, false).Stopped
}

func goThrough(ctx context.Context, dir, service string, expected []string, steps []Step, adopt bool) Found {
	removeStaleTemporaries(dir, service, time.Now())
	var found Found
	for _, file := range RecordFiles(dir, service) {
		r, ok := ReadRecord(file)
		switch {
		case !ok || !SameProcess(ctx, r.Identity):
			_ = removeIn(dir, filepath.Base(file))
		case !slices.Equal(r.Command, expected):
			// Running, but not what we would start: kept, never signalled.
		case adopt && found.Adopted == nil:
			id := r.Identity
			found.Adopted = &id
		default:
			TerminateIdentified(ctx, r.Identity, steps)
			_ = removeIn(dir, filepath.Base(file))
			found.Stopped = append(found.Stopped, r.PID)
		}
	}
	return found
}

// RemoveRecord removes service's record of pid in dir.
func RemoveRecord(dir, service string, pid int32) error {
	err := removeIn(dir, service+"."+strconv.Itoa(int(pid))+".json")
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}
