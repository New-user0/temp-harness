/** Dependency-free IPC names shared with the sandboxed mandatory-update preload. */
export const MANDATORY_IPC = {
  status: 'orbit-desktop:mandatory-status', state: 'orbit-desktop:mandatory-state', action: 'orbit-desktop:mandatory-action',
} as const
