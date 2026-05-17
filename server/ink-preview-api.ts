import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { render, type Instance } from 'ink'
import type { ViteDevServer } from 'vite'
import type { InkFrame, InkStory, InkStoryModule } from './ink/types'

type JsonBody = {
  story?: string
  columns?: number
  input?: string
}

class MemoryStdout extends EventEmitter {
  readonly isTTY = true
  readonly rows = 24
  readonly columns: number
  frame = ''
  frameCount = 0
  updatedAt = Date.now()

  constructor(columns: number) {
    super()
    this.columns = columns
  }

  write = (chunk: unknown, encodingOrCallback?: unknown, callback?: unknown) => {
    this.frame = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
    this.frameCount += 1
    this.updatedAt = Date.now()
    this.emit('frame', this.frame)

    if (typeof encodingOrCallback === 'function') encodingOrCallback()
    if (typeof callback === 'function') callback()

    return true
  }

  getColorDepth = () => 8
  hasColors = () => true
}

class MemoryStderr extends MemoryStdout {}

class MemoryStdin extends EventEmitter {
  isTTY = true
  private data: string | null = null

  write = (data: string) => {
    this.data = data
    this.emit('readable')
    this.emit('data', data)
  }

  read = () => {
    const data = this.data
    this.data = null
    return data
  }

  setEncoding = () => {}
  setRawMode = () => {}
  resume = () => {}
  pause = () => {}
  ref = () => {}
  unref = () => {}
}

class InkSession {
  private readonly story: InkStory
  private readonly columns: number
  private readonly stdout: MemoryStdout
  private readonly stderr: MemoryStderr
  private readonly stdin = new MemoryStdin()
  private readonly instance: Instance

  constructor(story: InkStory, columns: number) {
    this.story = story
    this.columns = columns
    this.stdout = new MemoryStdout(columns)
    this.stderr = new MemoryStderr(columns)
    this.instance = render(story.render(), {
      stdout: this.stdout as unknown as NodeJS.WriteStream,
      stderr: this.stderr as unknown as NodeJS.WriteStream,
      stdin: this.stdin as unknown as NodeJS.ReadStream,
      debug: true,
      exitOnCtrlC: false,
      patchConsole: false,
    })
  }

  async input(value: string) {
    this.stdin.write(value)
    await this.flush()
  }

  async rerender() {
    this.instance.rerender(this.story.render())
    await this.flush()
  }

  async flush() {
    const startedAt = Date.now()

    while (!hasVisibleText(this.snapshot().frame) && Date.now() - startedAt < 500) {
      await new Promise((resolve) => windowlessTimeout(resolve, 16))
    }
  }

  snapshot(): InkFrame {
    return {
      storyId: this.story.id,
      columns: this.columns,
      frame: this.stdout.frame || this.stderr.frame,
      frameCount: this.stdout.frameCount + this.stderr.frameCount,
      updatedAt: Math.max(this.stdout.updatedAt, this.stderr.updatedAt),
    }
  }

  close() {
    this.instance.unmount()
    this.instance.cleanup()
  }
}

const windowlessTimeout = (resolve: (value: unknown) => void, ms: number) => {
  setTimeout(resolve, ms)
}

const ansiControlPattern = new RegExp(`${String.fromCharCode(27)}\\[[0-?]*[ -/]*[@-~]`, 'g')

const hasVisibleText = (value: string) => {
  return value.replace(ansiControlPattern, '').trim().length > 0
}

const readBody = async (req: IncomingMessage): Promise<JsonBody> => {
  const chunks: Buffer[] = []

  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }

  if (chunks.length === 0) return {}

  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as JsonBody
}

const sendJson = (res: ServerResponse, body: unknown, status = 200) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

const parseColumns = (value: unknown) => {
  const columns = Number(value)

  if (!Number.isFinite(columns)) return 100

  return Math.max(40, Math.min(160, Math.round(columns)))
}

export const createInkPreviewApi = (server: ViteDevServer) => {
  let version = Date.now()
  const sessions = new Map<string, InkSession>()

  const resetAll = () => {
    for (const session of sessions.values()) {
      session.close()
    }

    sessions.clear()
  }

  const loadStories = async () => {
    const module = (await server.ssrLoadModule(
      `/server/ink/stories.tsx?v=${version}`,
    )) as InkStoryModule

    return module.stories
  }

  const findStory = async (id?: string) => {
    const stories = await loadStories()
    const story = stories.find((item: InkStory) => item.id === id) ?? stories[0]

    if (!story) {
      throw new Error('No Ink preview stories found')
    }

    return { stories, story }
  }

  const getSession = async (storyId?: string, columnsValue?: number) => {
    const columns = parseColumns(columnsValue)
    const { story } = await findStory(storyId)
    const key = `${story.id}:${columns}`
    const existing = sessions.get(key)

    if (existing) return existing

    const session = new InkSession(story, columns)
    sessions.set(key, session)
    await session.rerender()

    return session
  }

  const resetSession = async (storyId?: string, columnsValue?: number) => {
    const columns = parseColumns(columnsValue)
    const { story } = await findStory(storyId)
    const key = `${story.id}:${columns}`

    sessions.get(key)?.close()
    sessions.delete(key)

    return getSession(story.id, columns)
  }

  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/__ink-preview')) {
      next()
      return
    }

    try {
      const url = new URL(req.url, 'http://localhost')

      if (req.method === 'GET' && url.pathname === '/__ink-preview/stories') {
        const stories = await loadStories()
        sendJson(
          res,
          stories.map((story: InkStory) => ({ id: story.id, title: story.title })),
        )
        return
      }

      if (req.method === 'GET' && url.pathname === '/__ink-preview/frame') {
        const session = await getSession(
          url.searchParams.get('story') ?? undefined,
          parseColumns(url.searchParams.get('columns')),
        )
        sendJson(res, session.snapshot())
        return
      }

      if (req.method === 'POST' && url.pathname === '/__ink-preview/input') {
        const body = await readBody(req)
        const session = await getSession(body.story, body.columns)
        await session.input(body.input ?? '')
        sendJson(res, session.snapshot())
        return
      }

      if (req.method === 'POST' && url.pathname === '/__ink-preview/reset') {
        const body = await readBody(req)
        const session = await resetSession(body.story, body.columns)
        sendJson(res, session.snapshot())
        return
      }

      sendJson(res, { error: 'Not found' }, 404)
    } catch (error) {
      sendJson(
        res,
        {
          storyId: 'error',
          columns: 100,
          frame: '',
          frameCount: 0,
          updatedAt: Date.now(),
          error: error instanceof Error ? error.stack ?? error.message : String(error),
        } satisfies InkFrame,
        500,
      )
    }
  }

  return {
    bumpVersion() {
      version = Date.now()
      resetAll()
    },
    middleware,
    resetAll,
  }
}
