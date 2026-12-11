// Command preparepostgres prepares the same verified archive for every desktop end-to-end fixture.
package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"node/internal/supervisor/pgdist"
)

func main() {
	archive, err := prepare()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println(archive)
}

func prepare() (string, error) {
	base, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	return pgdist.FetchArchive(context.Background(), filepath.Join(base, "appnode-tests"))
}
