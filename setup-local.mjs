// Initialize an extracted download without Git or any network requests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { localProfile } from './profiles/local.mjs'

const configDir = 'config/local'

function create(path, body) {
  try {
    writeFileSync(path, body, { flag: 'wx', mode: 0o600 })
    console.log('Created ' + path)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    console.log('Kept existing ' + path)
  }
}

function setup() {
  const profile = localProfile()
  const env = readFileSync('.env.local.example', 'utf8')
    .replace(/^ORBIT_PORT=8080/m, 'ORBIT_PORT=8090')
    .replace('# ORBIT_CONFIG_DIR=config/local', 'ORBIT_CONFIG_DIR=' + configDir)
  const models = readFileSync('config/models.example.json', 'utf8')
  mkdirSync(configDir, { recursive: true, mode: 0o700 })
  create(join(configDir, 'models.json'), models)
  for (const [name, contents] of Object.entries(profile)) create(join(configDir, name), contents)
  create('.env.local', env)
  const settings = parseEnv(readFileSync('.env.local', 'utf8'))
  const selected = process.env.ORBIT_CONFIG_DIR || settings.ORBIT_CONFIG_DIR || 'config'
  if (resolve(selected) !== resolve(configDir) || process.env.ORBIT_LOCAL_ENV_FILE) {
    console.warn('An existing environment selects other settings. Use ORBIT_CONFIG_DIR=config/local in the active local environment to select this profile.')
  }
  console.log('Supply Tachyon settings in .env.local. Review the preconfigured model routes in config/local/models.json.')
  console.log('Run pnpm check:knowledge and pnpm check:local before pnpm local.')
}

try {
  setup()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
