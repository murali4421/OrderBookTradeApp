import { roundTick } from './fnoUniverse.ts';
import type { LiveTickUpdate } from '../types/market.ts';

const TV_WS_URL = 'wss://data.tradingview.com/socket.io/websocket';

export function encodeTvFrame(method: string, params: unknown[]): string {
  const body = JSON.stringify({ m: method, p: params });
  return `~m~${body.length}~m~${body}`;
}

export function decodeTvFrames(raw: string): string[] {
  const frames: string[] = [];
  let idx = 0;
  while (idx < raw.length) {
    if (!raw.startsWith('~m~', idx)) break;
    const lenStart = idx + 3;
    const lenEnd = raw.indexOf('~m~', lenStart);
    if (lenEnd === -1) break;
    const len = Number(raw.slice(lenStart, lenEnd));
    if (!Number.isFinite(len) || len < 0) break;
    const payloadStart = lenEnd + 3;
    const payloadEnd = payloadStart + len;
    frames.push(raw.slice(payloadStart, payloadEnd));
    idx = payloadEnd;
  }
  return frames;
}

export function parseTvQsdFrame(payload: string, nowMs: number): LiveTickUpdate | null {
  if (!payload || payload[0] !== '{') return null;
  try {
    const parsed = JSON.parse(payload) as {
      m?: string;
      p?: [string, { n?: string; s?: string; v?: Record<string, unknown> }];
    };
    if (parsed.m !== 'qsd' || !Array.isArray(parsed.p) || !parsed.p[1]) {
      return null;
    }
    const item = parsed.p[1];
    if (item.s !== 'ok' || !item.n || !item.v) return null;

    const rawName = String(item.n);
    const symbol = rawName.includes(':')
      ? rawName.split(':')[1].toUpperCase().trim()
      : rawName.toUpperCase().trim();
    if (!symbol) return null;

    const v = item.v;
    const lp = Number(v.lp);
    if (!Number.isFinite(lp) || lp <= 0) return null;

    const ch = v.ch !== undefined ? Number(v.ch) : undefined;
    const chp = v.chp !== undefined ? Number(v.chp) : undefined;
    const vol = v.volume !== undefined ? Number(v.volume) : undefined;
    const hi = v.high_price !== undefined ? Number(v.high_price) : undefined;
    const lo = v.low_price !== undefined ? Number(v.low_price) : undefined;

    return {
      symbol,
      ltp: roundTick(lp),
      pointsChange: ch !== undefined && Number.isFinite(ch) ? roundTick(ch) : undefined,
      pctChange: chp !== undefined && Number.isFinite(chp) ? Number(chp.toFixed(2)) : undefined,
      volume: vol !== undefined && Number.isFinite(vol) && vol > 0 ? Math.round(vol) : undefined,
      dayHigh: hi !== undefined && Number.isFinite(hi) && hi > 0 ? roundTick(hi) : undefined,
      dayLow: lo !== undefined && Number.isFinite(lo) && lo > 0 ? roundTick(lo) : undefined,
      timestampMs: nowMs,
    };
  } catch {
    return null;
  }
}

const MAX_WS_SYMBOLS = 1850;

export class TvRealtimeStream {
  private ws: WebSocket | null = null;
  private sessionId = `qs_${Math.random().toString(36).slice(2, 10)}`;
  private subscribedSymbols = new Set<string>();
  private desiredSymbols: string[] = [];
  private isConnected = false;
  private isStopped = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelayMs = 1000;
  private onTicks: (ticks: LiveTickUpdate[]) => void;

  constructor(onTicks: (ticks: LiveTickUpdate[]) => void) {
    this.onTicks = onTicks;
  }

  start(initialSymbols: string[] = []): void {
    this.isStopped = false;
    this.desiredSymbols = Array.from(new Set(initialSymbols)).slice(0, MAX_WS_SYMBOLS);
    if (!this.ws) {
      this.connect();
    }
  }

  stop(): void {
    this.isStopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.isConnected = false;
    this.subscribedSymbols.clear();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  setSymbols(symbols: string[]): void {
    const deduped = Array.from(new Set(symbols)).slice(0, MAX_WS_SYMBOLS);
    this.desiredSymbols = deduped;
    if (!this.isConnected || !this.ws || this.ws.readyState !== 1) return;

    const toAdd = deduped.filter((s) => !this.subscribedSymbols.has(s));
    if (toAdd.length === 0) return;
    this.subscribeBatch(toAdd);
  }

  private subscribeBatch(symbols: string[]): void {
    if (!this.ws || this.ws.readyState !== 1 || symbols.length === 0) return;
    const remainingCapacity = MAX_WS_SYMBOLS - this.subscribedSymbols.size;
    if (remainingCapacity <= 0) return;
    const capped = symbols.slice(0, remainingCapacity);
    const chunkSize = 250;
    for (let i = 0; i < capped.length; i += chunkSize) {
      const chunk = capped.slice(i, i + chunkSize);
      const tickers = chunk.map((s) => (s.includes(':') ? s : `NSE:${s}`));
      this.ws.send(encodeTvFrame('quote_add_symbols', [this.sessionId, ...tickers]));
      for (const s of chunk) this.subscribedSymbols.add(s);
    }
  }

  private connect(): void {
    if (this.isStopped || typeof WebSocket === 'undefined') return;
    this.sessionId = `qs_${Math.random().toString(36).slice(2, 10)}`;
    this.subscribedSymbols.clear();

    try {
      const isNode = typeof window === 'undefined';
      this.ws = isNode
        ? new (WebSocket as unknown as new (
            url: string,
            opts?: { headers?: Record<string, string> }
          ) => WebSocket)(TV_WS_URL, {
            headers: { Origin: 'https://www.tradingview.com' },
          })
        : new WebSocket(TV_WS_URL);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      if (!this.ws || this.isStopped) return;
      this.isConnected = true;
      this.reconnectDelayMs = 1000;
      this.ws.send(encodeTvFrame('set_auth_token', ['unauthorized_user_token']));
      this.ws.send(encodeTvFrame('quote_create_session', [this.sessionId]));
      this.ws.send(
        encodeTvFrame('quote_set_fields', [
          this.sessionId,
          'lp',
          'ch',
          'chp',
          'volume',
          'high_price',
          'low_price',
        ])
      );
      if (this.desiredSymbols.length > 0) {
        this.subscribeBatch(this.desiredSymbols);
      }
    };

    this.ws.onmessage = (event) => {
      const raw = typeof event.data === 'string' ? event.data : String(event.data || '');
      if (!raw) return;
      const frames = decodeTvFrames(raw);
      const nowMs = Date.now();
      const ticks: LiveTickUpdate[] = [];

      for (const frame of frames) {
        if (frame.startsWith('~h~')) {
          if (this.ws && this.ws.readyState === 1) {
            this.ws.send(`~m~${frame.length}~m~${frame}`);
          }
          continue;
        }
        const tick = parseTvQsdFrame(frame, nowMs);
        if (tick) ticks.push(tick);
      }

      if (ticks.length > 0) {
        this.onTicks(ticks);
      }
    };

    this.ws.onerror = () => {
      // handled in onclose
    };

    this.ws.onclose = () => {
      this.isConnected = false;
      this.ws = null;
      this.subscribedSymbols.clear();
      if (!this.isStopped) {
        this.scheduleReconnect();
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.isStopped || this.reconnectTimer) return;
    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(10_000, this.reconnectDelayMs * 1.6);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }
}
