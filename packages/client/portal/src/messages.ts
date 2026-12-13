/** Text supplied by the host portal or selected by locale. */
const en = {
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

/** Localized labels, status updates and recovery instructions. */
export type OrbitPortalMessages = typeof en

/** Built-in translations indexed by the portal language. */
export const messages = {
  en,
  zh: {
    heading: 'Orbit',
    welcome: '你想了解什么？',
    hint: '询问工作中的问题。打开回答下方的来源即可核实详情。',
    signedOut: '请登录门户以使用 Orbit。',
    connecting: '正在连接 Orbit…',
    disconnected: '连接已断开。请重新连接并查看会话，然后再提问。',
    invalid: 'Orbit 无法读取响应。请重新连接以加载会话。',
    denied: 'Orbit 无法验证你的会话。请重新登录门户并重试。',
    failed: '请求失败。请查看会话后重试。',
    retry: '重新连接',
    recent: '会话',
    create: '新建会话',
    untitled: '未命名会话',
    loading: '正在加载会话…',
    prompt: '询问 Orbit',
    send: '发送',
    stop: '停止',
    stopping: '正在停止…',
    waiting: '正在处理…',
    you: '你',
    evidence: '来源',
    updated: '更新于',
  } satisfies OrbitPortalMessages,
}
