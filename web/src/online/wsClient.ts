export type WSEventType =
  | 'join'
  | 'leave'
  | 'roll'
  | 'move'
  | 'chat'
  | 'game_state'
  | 'error'
  | 'connected'
  | 'disconnected'
  | 'reconnecting'

export interface WSAction {
  type: string
  payload?: unknown
}

type EventHandler = (data: unknown) => void

const PING_INTERVAL_MS = 30_000
const BASE_RECONNECT_DELAY_MS = 1_000
const MAX_RECONNECT_DELAY_MS = 30_000

export class WSClient {
  private ws: WebSocket | null = null
  private url: string
  private handlers = new Map<WSEventType, Set<EventHandler>>()
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private reconnectDelay = BASE_RECONNECT_DELAY_MS
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private intentionalClose = false
  private _connected = false

  constructor(url: string) {
    this.url = url
  }

  get connected(): boolean {
    return this._connected
  }

  connect(): void {
    this.intentionalClose = false
    try {
      this.ws = new WebSocket(this.url)

      this.ws.onopen = () => {
        this._connected = true
        this.reconnectDelay = BASE_RECONNECT_DELAY_MS
        this.emit('connected', null)
        this.startPing()
      }

      this.ws.onclose = () => {
        this._connected = false
        this.stopPing()
        this.emit('disconnected', null)
        if (!this.intentionalClose) {
          this.scheduleReconnect()
        }
      }

      this.ws.onerror = () => {
        this.emit('error', { message: 'WebSocket error' })
      }

      this.ws.onmessage = (event: MessageEvent) => {
        try {
          const msg = JSON.parse(event.data as string)
          if (msg.type === 'pong') return
          if (msg.type) {
            this.emit(msg.type as WSEventType, msg.payload ?? msg)
          }
        } catch {
          // non-JSON message, ignore
        }
      }
    } catch {
      this.emit('error', { message: 'Failed to create WebSocket' })
      this.scheduleReconnect()
    }
  }

  disconnect(): void {
    this.intentionalClose = true
    this.stopPing()
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    this._connected = false
  }

  send(action: WSAction): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(action))
    }
  }

  on(event: WSEventType, handler: EventHandler): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set())
    }
    this.handlers.get(event)!.add(handler)
    return () => this.off(event, handler)
  }

  off(event: WSEventType, handler: EventHandler): void {
    this.handlers.get(event)?.delete(handler)
  }

  private emit(event: WSEventType, data: unknown): void {
    this.handlers.get(event)?.forEach((h) => {
      try {
        h(data)
      } catch {
        // handler error — swallow to protect other handlers
      }
    })
  }

  private startPing(): void {
    this.stopPing()
    this.pingTimer = setInterval(() => {
      this.send({ type: 'ping' })
    }, PING_INTERVAL_MS)
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose) return

    this.emit('reconnecting', {
      delay: this.reconnectDelay,
      attempt: Math.round(Math.log2(this.reconnectDelay / BASE_RECONNECT_DELAY_MS)) + 1,
    })

    this.reconnectTimer = setTimeout(() => {
      this.connect()
    }, this.reconnectDelay)

    // Exponential backoff with jitter
    const jitter = Math.random() * 500
    this.reconnectDelay = Math.min(
      this.reconnectDelay * 2 + jitter,
      MAX_RECONNECT_DELAY_MS,
    )
  }
}
