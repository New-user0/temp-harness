/** The official connectors the Connectors tab offers, in display order. */

/** Dictionary prefix of one connector's title and description: its package name without the scope prefix. */
export type ConnectorId = 'feishu' | 'wecom' | 'dingtalk' | 'tencent-meeting' | 'notion' | 'tencent-docs' | 'linear'

/** One official connector bundle. */
export interface Connector {
  /** Dictionary prefix of its title and description. */
  readonly id: ConnectorId
  /** npm package name of its bundle, released with ORBIT_HARNESS at the same version. */
  readonly packageName: string
}

/** Every official connector, in display order. */
export const CONNECTORS: readonly Connector[] = [
  { id: 'feishu', packageName: '@orbit/feishu' },
  { id: 'wecom', packageName: '@orbit/wecom' },
  { id: 'dingtalk', packageName: '@orbit/dingtalk' },
  { id: 'tencent-meeting', packageName: '@orbit/tencent-meeting' },
  { id: 'notion', packageName: '@orbit/notion' },
  { id: 'tencent-docs', packageName: '@orbit/tencent-docs' },
  { id: 'linear', packageName: '@orbit/linear' },
]
