/** English controls, status updates and recovery instructions. */
export const messages = {
  heading: 'Orbit',
  welcome: 'What would you like to know?',
  hint: 'Ask a question about your work. Open the sources below an answer to check the details.',
  signedOut: 'Sign in to your portal to use Orbit.',
  connecting: 'Connecting to Orbit…',
  disconnected: 'Connection lost. Reconnect and check the conversation before asking again.',
  invalid: 'Orbit received an unreadable response. Reconnect to reload your conversations.',
  denied: 'Orbit could not verify your session. Refresh your portal sign-in and try again.',
  failed: 'The request failed. Check your conversation before trying again.',
  retry: 'Reconnect',
  recent: 'Conversations',
  create: 'New conversation',
  untitled: 'Untitled conversation',
  loading: 'Loading conversation…',
  prompt: 'Ask Orbit',
  send: 'Send',
  stop: 'Stop',
  stopping: 'Stopping…',
  waiting: 'Working…',
  you: 'You',
  evidence: 'Sources',
  updated: 'Updated',
}

/** Labels available for host-specific English wording. */
export type OrbitPortalMessages = typeof messages
