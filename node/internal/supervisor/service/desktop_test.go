package service

import (
	"context"
	"reflect"
	"testing"
)

func TestDesktopAdoptsSocketOnlyConfiguration(t *testing.T) {
	before := Config{Data: "/data", Local: "/data/appnode.sock"}
	opts := InstallOptions{RPID: "localhost", Origins: []string{"http://localhost:53000"}, Port: 53000}
	got, err := desktopConfig(before, opts)
	if err != nil {
		t.Fatal(err)
	}
	expected := before
	expected.DesktopVersion, expected.Listen = 1, "127.0.0.1:53000"
	expected.RPID, expected.Origins = opts.RPID, opts.Origins
	if !reflect.DeepEqual(got, expected) {
		t.Fatalf("adopted configuration = %+v, want %+v", got, expected)
	}
	opts.Port++
	again, err := desktopConfig(got, opts)
	if err != nil || !reflect.DeepEqual(again, got) {
		t.Fatalf("repeated adoption changed the installation: %+v, %v", again, err)
	}
}

func TestDesktopPreservesExistingPasskeyTrust(t *testing.T) {
	opts := InstallOptions{RPID: "localhost", Origins: []string{"http://localhost:53000"}, Port: 53000}
	for _, tc := range []struct {
		name   string
		before Config
	}{
		{"newer installation", Config{DesktopVersion: 2}},
		{"different relying party", Config{RPID: "different.example", Origins: opts.Origins}},
		{"additional origin", Config{RPID: opts.RPID, Origins: []string{"https://localhost"}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := desktopConfig(tc.before, opts); err == nil {
				t.Fatal("incompatible desktop configuration was accepted")
			}
		})
	}
}

func TestDesktopConfigurationKeepsInstalledNodeIdentity(t *testing.T) {
	in, programs := fixture(t)
	ctx := t.Context()
	opts := InstallOptions{Program: program(t, programs, "1.0.0"), RPID: "localhost", Origins: []string{"http://localhost:53000"}, Port: 53000}
	installed, err := in.Install(ctx, InstallOptions{Program: opts.Program})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = in.Stop(context.WithoutCancel(ctx)) })
	adopted, err := in.ConfigureDesktop(ctx, opts)
	if err != nil || !adopted.Answers || adopted.NodeID != installed.NodeID {
		t.Fatalf("installation adoption failed: %+v, %v", adopted, err)
	}
	unchanged, err := in.ConfigureDesktop(ctx, opts)
	if err != nil || !unchanged.Answers || unchanged.NodeID != installed.NodeID {
		t.Fatalf("existing installation was not reused: %+v, %v", unchanged, err)
	}
	opts.Origins = append(opts.Origins, "https://other.example")
	if _, err := in.ConfigureDesktop(ctx, opts); err == nil {
		t.Fatal("configuration extended the installed origin list")
	}
	config, err := ReadConfig(in.Paths.ConfigFile())
	if err != nil || len(config.Origins) != 1 || !in.Status(ctx).Answers {
		t.Fatalf("refused configuration disrupted the node: %+v, %v", config, err)
	}
}
