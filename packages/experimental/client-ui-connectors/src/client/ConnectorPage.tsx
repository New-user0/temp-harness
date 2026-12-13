/**
 * The page the Connectors tab draws for an official connector the profile does not hold: its icon, title, state,
 * description, Install action, and feature preview.
 */
import { useCallback, type ReactNode } from 'react'
import { Button, Tag } from '@orbit/client-ui-primitives/client'
import type { Translate } from '@orbit/client-ui-slots/client'
import type { PluginTabProps } from '@orbit/client-ui-plugin-manager/client'
import dingtalk from './assets/previews/dingtalk.svg'
import feishu from './assets/previews/feishu.svg'
import linear from './assets/previews/linear.svg'
import notion from './assets/previews/notion.svg'
import tencentDocs from './assets/previews/tencent-docs.svg'
import tencentMeeting from './assets/previews/tencent-meeting.svg'
import wecom from './assets/previews/wecom.svg'
import type { Connector, ConnectorId } from './connectors.ts'
import type { ConnectorStatus } from './connectors-store.ts'
import type { ConnectorsLocaleKey } from './locales.ts'
import css from './ConnectorsTab.module.css'

const PREVIEWS: Readonly<Record<ConnectorId, string>> = {
  'feishu': feishu, 'wecom': wecom, 'dingtalk': dingtalk,
  'tencent-meeting': tencentMeeting, 'notion': notion,
  'tencent-docs': tencentDocs, 'linear': linear,
}

/**
 * Show one official connector before its installation, under the crumb the Plugins page draws. Install hands the page's
 * install dialog the connector at the running release, as the connector's row does; once the profile holds the
 * connector, the page leads to the connector's page on Installed instead.
 * @param props - the connector with its icon and state, the release, the dictionary, and the Plugins page's callbacks.
 * @returns the page's content.
 */
export function ConnectorPage({ connector, icon, status, version, t, install, openPackage }: {
  readonly connector: Connector
  /** The connector's brand icon, as its row shows it. */
  readonly icon: string
  readonly status: ConnectorStatus | undefined
  /** ORBIT_HARNESS release Install asks for; a build that carries none offers no Install. */
  readonly version: string | undefined
  readonly t: Translate<ConnectorsLocaleKey>
  readonly install: PluginTabProps['install']
  readonly openPackage: PluginTabProps['openPackage']
}): ReactNode {
  const { id, packageName } = connector
  const title = t(`${id}.title`)
  const installConnector = useCallback((): void => {
    /* v8 ignore next -- the install button renders only once the connector declares a version */
    if (version === undefined) return
    install({ spec: `${packageName}@${version}`, title, version })
  }, [install, packageName, title, version])
  const open = useCallback((): void => { openPackage(packageName) }, [openPackage, packageName])
  return (
    <div data-connector-page={id}>
      <div className={css.pageHead}>
        <span className={css.icon} aria-hidden="true"><img src={icon} width={36} height={36} alt="" /></span>
        {status === 'missing' && version !== undefined
          ? (
            <Button variant="outline" size="sm" aria-label={t('installTitle', { name: title })} onClick={installConnector}>
              {t('install')}
            </Button>
          )
          : null}
        {status === 'installed' || status === 'enabled'
          ? <Button variant="ghost" size="sm" aria-label={t('openTitle', { name: title })} onClick={open}>{t('installed')}</Button>
          : null}
      </div>
      <div className={css.pageMain}>
        <div className={css.pageTitleRow}>
          <h3 className={css.pageTitle}>{title}</h3>
          {status === 'missing' ? <Tag>{t('notInstalled')}</Tag> : null}
        </div>
        <p className={css.pageDescription}>{t(`${id}.description`)}</p>
      </div>
      <img className={css.preview} src={PREVIEWS[id]} width={640} height={300}
        alt={t('previewTitle', { name: title })} />
    </div>
  )
}
