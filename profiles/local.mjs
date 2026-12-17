import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { knowledgeContext, readConfig } from '../workspace/packages/mcp/mcp-manager/src/settings.ts'

// Select both files as a pair. A partial profile should never silently fall back
// to the example settings. Local runtime edits always go to config/local.
export function localProfile() {
  const source = join('profiles', 'local', 'config')
  if (!existsSync(source)) {
    const template = name => readFileSync(join('config', name + '.example.json'), 'utf8')
    console.log('Using example settings. All MCP connections start disabled.')
    return { 'mcp.json': template('mcp'), 'knowledge.json': template('knowledge') }
  }
  const mcp = readConfig(source, 'mcp.json')
  const knowledge = knowledgeContext(source)
  if (!mcp?.mcpServers || typeof mcp.mcpServers !== 'object' || Array.isArray(mcp.mcpServers) || !knowledge) {
    throw new Error('The bundled profile needs both mcp.json and knowledge.json. Extract the full branch download.')
  }
  console.log('Using the bundled local profile from profiles/local/config.')
  return {
    'mcp.json': JSON.stringify(mcp, null, 2) + '\n',
    'knowledge.json': JSON.stringify(JSON.parse(knowledge), null, 2) + '\n',
  }
}
