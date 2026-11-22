package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"node/internal/supervisor"
	"node/internal/supervisor/service"
)

// Installation is how offline commands find the node's folders; nil uses service.Here().
type Installation = service.Installation

// Status reports what the service manager and the node say; works when the node is stopped.
func Status(ctx context.Context, in *Installation) (service.Health, error) {
	inst, err := installation(in)
	if err != nil {
		return service.Health{}, err
	}
	return inst.Status(ctx), nil
}

// Start starts the installed service.
func Start(ctx context.Context, in *Installation) (service.Health, error) {
	inst, err := installation(in)
	if err != nil {
		return service.Health{}, err
	}
	return inst.Start(ctx)
}

// Stop stops the installed service.
func Stop(ctx context.Context, in *Installation) error {
	inst, err := installation(in)
	if err != nil {
		return err
	}
	return inst.Stop(ctx)
}

// Logs writes the node's log files from disk (works with the node stopped).
func Logs(in *Installation, w io.Writer, name string) error {
	inst, err := installation(in)
	if err != nil {
		return err
	}
	layout := supervisor.NewLayout(inst.Paths.Data)
	if name == "" {
		name = "node.log"
	}
	base, err := safeLogName(name)
	if err != nil {
		return err
	}
	root, err := os.OpenRoot(layout.LogsDir)
	if err != nil {
		return err
	}
	raw, err := root.ReadFile(base)
	_ = root.Close()
	if err != nil {
		return err
	}
	_, err = w.Write(raw)
	return err
}

// DoctorReport is what `doctor` prints: installation, service, records and log presence, with
// no need for the node to answer.
type DoctorReport struct {
	Data           string         `json:"data"`
	Config         string         `json:"config,omitempty"`
	Service        service.State  `json:"service"`
	Listen         string         `json:"listen,omitempty"`
	NodeID         string         `json:"nodeId,omitempty"`
	Answers        bool           `json:"answers"`
	Logs           []string       `json:"logs"`
	ProcessRecords []DoctorRecord `json:"processRecords"`
	Problems       []string       `json:"problems,omitempty"`
}

// DoctorRecord is one process record on disk.
type DoctorRecord struct {
	Service string   `json:"service"`
	PID     int32    `json:"pid"`
	Command []string `json:"command"`
	Alive   bool     `json:"alive"`
	Path    string   `json:"path"`
}

// Doctor reads the service manager and the data folder without needing the node to answer.
func Doctor(ctx context.Context, in *Installation) (DoctorReport, error) {
	inst, err := installation(in)
	if err != nil {
		return DoctorReport{}, err
	}
	rep := doctorFromDisk(ctx, inst.Paths)
	h := inst.Status(ctx)
	rep.Service = h.Service
	rep.Listen = h.Listen
	rep.NodeID = h.NodeID
	rep.Answers = h.Answers
	if h.Problem != "" {
		rep.Problems = append(rep.Problems, h.Problem)
	}
	return rep, nil
}

// doctorFromDisk reads config, logs and process records; no service manager and no API.
func doctorFromDisk(ctx context.Context, paths service.Paths) DoctorReport {
	rep := DoctorReport{Data: paths.Data, Logs: []string{}, ProcessRecords: []DoctorRecord{}}
	appendConfig(&rep, paths)
	layout := supervisor.NewLayout(paths.Data)
	appendLogs(&rep, layout.LogsDir)
	appendProcessRecords(ctx, &rep, layout.RunDir)
	return rep
}

func appendConfig(rep *DoctorReport, paths service.Paths) {
	if _, err := os.Stat(paths.ConfigFile()); err == nil {
		rep.Config = paths.ConfigFile()
	} else if !os.IsNotExist(err) {
		rep.Problems = append(rep.Problems, err.Error())
	}
}

func appendLogs(rep *DoctorReport, logsDir string) {
	entries, err := os.ReadDir(logsDir)
	if err != nil {
		if !os.IsNotExist(err) {
			rep.Problems = append(rep.Problems, "logs: "+err.Error())
		}
		return
	}
	for _, e := range entries {
		if e.Type().IsRegular() {
			rep.Logs = append(rep.Logs, e.Name())
		}
	}
}

func appendProcessRecords(ctx context.Context, rep *DoctorReport, runDir string) {
	entries, err := os.ReadDir(runDir)
	if err != nil {
		if !os.IsNotExist(err) {
			rep.Problems = append(rep.Problems, "run: "+err.Error())
		}
		return
	}
	for _, e := range entries {
		if !e.Type().IsRegular() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		path := filepath.Join(runDir, e.Name())
		r, ok := supervisor.ReadRecord(path)
		if !ok {
			rep.Problems = append(rep.Problems, "unreadable record: "+e.Name())
			continue
		}
		rep.ProcessRecords = append(rep.ProcessRecords, DoctorRecord{
			Service: r.Service, PID: r.PID, Command: r.Command,
			Alive: supervisor.SameProcess(ctx, r.Identity), Path: path,
		})
	}
}

// safeLogName accepts only a single path segment (no separators or "..").
func safeLogName(name string) (string, error) {
	if name == "" {
		name = "node.log"
	}
	base := filepath.Base(name)
	if base != name || base == "." || base == ".." || strings.ContainsAny(base, `/\`) {
		return "", fmt.Errorf("cli: log name must be a plain file under the logs folder")
	}
	return base, nil
}

func installation(in *Installation) (*Installation, error) {
	if in != nil {
		return in, nil
	}
	return service.Here()
}

func writeJSON(w io.Writer, v any) error {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(v)
}
