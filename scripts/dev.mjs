import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const backendRoot = join(root, 'backend')
const python = process.platform === 'win32'
  ? join(backendRoot, '.venv', 'Scripts', 'python.exe')
  : join(backendRoot, '.venv', 'bin', 'python')

if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'))

if (!existsSync(python)) {
  console.error('WayWeave API environment is missing. Create backend\\.venv and install backend\\requirements.txt first.')
  process.exit(1)
}

function findFreePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('Could not reserve an API port.'))
        return
      }
      server.close((error) => error ? reject(error) : resolvePort(address.port))
    })
  })
}

const sleep = (milliseconds) => new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds))

let api
let frontend
let stopping = false
const stop = () => {
  if (stopping) return
  stopping = true
  api?.kill()
  frontend?.kill()
}

process.once('SIGINT', stop)
process.once('SIGTERM', stop)

try {
  const apiPort = await findFreePort()
  api = spawn(python, [
    '-m', 'uvicorn', 'app.main:app',
    '--host', '127.0.0.1',
    '--port', String(apiPort),
    '--reload',
  ], { cwd: backendRoot, stdio: 'inherit' })
  api.once('error', (error) => console.error(`Could not start WayWeave API: ${error.message}`))

  let apiReady = false
  for (let attempt = 0; attempt < 40 && !stopping; attempt += 1) {
    if (api.exitCode !== null) throw new Error('WayWeave API exited before it became ready.')
    try {
      const response = await fetch(`http://127.0.0.1:${apiPort}/api/health`)
      if (response.ok) {
        const health = await response.json()
        if (health.status === 'ok' && health.demo === true) {
          apiReady = true
          break
        }
      }
    } catch {
      // The API may need a moment to start accepting requests.
    }
    await sleep(250)
  }
  if (!apiReady && !stopping) throw new Error('WayWeave API did not become ready within 10 seconds.')

  if (stopping) process.exit(0)
  const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js')
  frontend = spawn(process.execPath, [vite, '--host', '127.0.0.1'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VITE_API_URL: `http://127.0.0.1:${apiPort}` },
  })
  frontend.once('error', (error) => console.error(`Could not start Vite: ${error.message}`))
  await new Promise((resolveExit) => {
    api.once('exit', resolveExit)
    frontend.once('exit', resolveExit)
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : 'WayWeave development startup failed.')
  process.exitCode = 1
} finally {
  stop()
}
