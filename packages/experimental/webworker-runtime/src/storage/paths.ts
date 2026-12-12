/**
 * Virtual root of the worker host's in-memory filesystem. Kept
 * in one module so the process shim, the path/os shims, and the VFS image
 * collector cannot drift apart.
 */

/** Virtual filesystem root; `process.cwd()` and every absolute path start here. */
export const ORBIT_HARNESS_ROOT = '/orbit'

/** `$ORBIT_HARNESS_HOME`: durable-state directory inside the image. */
export const ORBIT_HARNESS_HOME = `${ORBIT_HARNESS_ROOT}/home`

/** Flat, symlink-free package tree resolved by the worker module loader. */
export const ORBIT_HARNESS_NODE_MODULES = `${ORBIT_HARNESS_ROOT}/node_modules`

/** Image configuration directory: the VFS manifest and the shipped agent presets. */
export const ORBIT_HARNESS_CONFIG = `${ORBIT_HARNESS_ROOT}/config`

/** Default (empty) workspace directory. */
export const ORBIT_HARNESS_WORKSPACE = `${ORBIT_HARNESS_ROOT}/workspace`

/** Temporary directory reported by `os.tmpdir()`. */
export const ORBIT_HARNESS_TMP = `${ORBIT_HARNESS_ROOT}/tmp`
