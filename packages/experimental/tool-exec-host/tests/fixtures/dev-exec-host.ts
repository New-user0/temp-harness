/**
 * The local execution-host provider as a fixture plugin. A profile row finds a bare package name only through the orbit
 * installation's dependency graph, which reaches `orbit-exec-host` and `orbit-tool-exec-host` through the Execution Host
 * bundle but not `orbit-exec-host-local`; this file imports it from this package's development dependencies.
 */
export * from '@orbit/exec-host-local'
