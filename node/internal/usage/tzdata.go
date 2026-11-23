package usage

// The time zone database, embedded (about 450 kB): the owner's day is counted in their time zone,
// and Windows has no database Go can read, so without it a node there could not load one. With
// it every system answers alike, for the Usage view and for the time zone an owner sets.
import _ "time/tzdata"
