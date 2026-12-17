// Local diagnostics only. Never send a tools/call or print URLs, server errors or headers.
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { knowledgeContext, loadServers } from './workspace/packages/mcp/mcp-manager/src/settings.ts'

const file = process.env.ORBIT_LOCAL_ENV_FILE || '.env.local'
const env = { ...(existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}), ...process.env }
let servers
try {
  const dir = env.ORBIT_CONFIG_DIR || 'config'
  servers = loadServers(dir, true, env)
  if (process.argv.includes('--offline')) {
    const knowledge = knowledgeContext(dir)
    const graph = servers.find(server => server.graph)?.graph
    console.log('Knowledge settings valid. Context characters ' + knowledge.length +
      '. Enabled sources ' + (servers.map(s => s.name).join(', ') || 'none') + '.')
    if (graph) console.log('Graph projection enabled. Labels ' + Object.keys(graph.fields).length +
      '. Directed paths ' + graph.paths.length + '.')
    servers = undefined
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
if (servers?.length === 0) {
  console.log('No local MCP servers enabled. Chat can run without MCP.')
} else if (servers) {
  const entry = new URL('./workspace/packages/mcp/mcp-client/lib/index.js', import.meta.url)
  if (!existsSync(entry)) {
    console.error('Run pnpm build before checking MCP connections.')
    process.exitCode = 1
  } else {
    const { probe } = await import(entry)
    await Promise.all(servers.map(async server => {
      try {
        const found = await probe(server, env)
        const missing = server.allowTools.filter(tool => !found.includes(tool))
        console.log(server.name + ' approved tools ' + (found.join(', ') || 'none'))
        if (missing.length) {
          console.error(server.name + ' missing tools ' + missing.join(', '))
          process.exitCode = 1
        }
      } catch {
        console.error(server.name + ' discovery failed. Check the endpoint, TLS, bearer token and read permissions.')
        process.exitCode = 1
      }
    }))
  }
}
