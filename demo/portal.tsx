import { createRoot } from 'react-dom/client'
import { OrbitPortal } from '../workspace/packages/client/portal/src/index.ts'

const portal = createRoot(document.querySelector('#portal')!)
const account = document.querySelector<HTMLSelectElement>('#account')
const session = document.querySelector<HTMLMetaElement>('meta[name="orbit-session"]')
const token = session?.content
session?.remove()
const endpoint = 'ws://' + window.location.host + '/socket'
function render() {
  portal.render(<OrbitPortal endpoint={endpoint} accessToken={token ?? account?.value} />)
}
account?.addEventListener('change', render)
render()
