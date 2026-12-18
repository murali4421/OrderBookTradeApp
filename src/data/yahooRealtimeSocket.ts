import { roundTick } from './fnoUniverse.ts';
import type { LiveTickUpdate } from '../types/market.ts';

const YAHOO_WS_URL = 'wss://streamer.finance.yahoo.com/';
const MAX_YAHOO_WS_SYMBOLS = 2000;

export function toYahooTicker(rawTicker: string): string {
  const clean = rawTicker.trim().toUpperCase();
  if (!clean) return '';
  if (clean.endsWith('.NS') || clean.endsWith('.BO')) return clean;
  if (clean.startsWith('BSE:')) return `${clean.slice(4)}.BO`;
  if (clean.startsWith('NSE:')) return `${clean.slice(4)}.NS`;
  return `${clean}.NS`;
}

export function fromYahooTicker(id: string): string {
  const upper = id.trim().toUpperCase();
  if (upper.endsWith('.NS') || upper.endsWith('.BO')) {
    return upper.slice(0, -3);
  }
  return upper;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

const textDecoder = new TextDecoder();

/**
 * Decodes Yahoo Finance PricingData base64 protobuf payload without external deps.
 */
export function decodeYahooPricingMessage(
  base64Payload: string,
  nowMs: number = Date.now()
): LiveTickUpdate | null {
  if (!base64Payload) return null;
  try {
    const bytes = decodeBase64ToBytes(base64Payload);
    if (bytes.length === 0) return null;

    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;

    const readVarint = (): bigint => {
      let result = 0n;
      let shift = 0n;
      while (offset < bytes.length) {
        const b = BigInt(bytes[offset++]);
        result |= (b & 0x7fn) << shift;
        if ((b & 0x80n) === 0n) break;
        shift += 7n;
      }
      return result;
    };

    const zigZagDecode = (n: bigint): number => Number((n >> 1n) ^ -(n & 1n));

    let rawId = '';
    let price = 0;
    let changePercent: number | undefined;
    let dayVolume: number | undefined;
    let dayHigh: number | undefined;
    let dayLow: number | undefined;
    let change: number | undefined;

    while (offset < bytes.length) {
      const tag = Number(readVarint());
      const field = tag >>> 3;
      const wire = tag & 7;

      if (wire === 2) {
        const len = Number(readVarint());
        if (len < 0 || offset + len > bytes.length) break;
        const slice = bytes.subarray(offset, offset + len);
        offset += len;
        if (field === 1) {
          rawId = textDecoder.decode(slice);
        }
      } else if (wire === 5) {
        if (offset + 4 > bytes.length) break;
        const val = dv.getFloat32(offset, true);
        offset += 4;
        if (field === 2) price = val;
        else if (field === 8) changePercent = val;
        else if (field === 10) dayHigh = val;
        else if (field === 11) dayLow = val;
        else if (field === 12) change = val;
      } else if (wire === 0) {
        const v = readVarint();
        if (field === 9) {
          const vol = zigZagDecode(v);
          if (Number.isFinite(vol) && vol > 0) dayVolume = Math.round(vol);
        }
      } else if (wire === 1) {
        if (offset + 8 > bytes.length) break;
        offset += 8;
      } else {
        break;
      }
    }

    const symbol = fromYahooTicker(rawId);
    if (!symbol || !Number.isFinite(price) || price <= 0) {
      return null;
    }

    return {
      symbol,
      ltp: roundTick(price),
      pointsChange:
        change !== undefined && Number.isFinite(change) ? roundTick(change) : undefined,
      pctChange:
        changePercent !== undefined && Number.isFinite(changePercent)
          ? Number(changePercent.toFixed(2))
          : undefined,
      volume: dayVolume,
      dayHigh:
        dayHigh !== undefined && Number.isFinite(dayHigh) && dayHigh > 0
          ? roundTick(dayHigh)
          : undefined,
      dayLow:
        dayLow !== undefined && Number.isFinite(dayLow) && dayLow > 0
          ? roundTick(dayLow)
          : undefined,
      timestampMs: nowMs,
    };
  } catch {
    return null;
  }
}

/**
 * Browser-safe real-time WebSocket client against Yahoo Finance's public streamer
 * (`wss://streamer.finance.yahoo.com/`), which accepts browser origins on static hosts
 * such as Azure Static Web Apps.
 */
export class YahooRealtimeStream {
  private ws: WebSocket | null = null;
  private subscribedTickers = new Set<string>();
  private desiredTickers: string[] = [];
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
    this.desiredTickers = Array.from(
      new Set(initialSymbols.map(toYahooTicker).filter(Boolean))
    ).slice(0, MAX_YAHOO_WS_SYMBOLS);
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
    this.subscribedTickers.clear();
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
    const deduped = Array.from(
      new Set(symbols.map(toYahooTicker).filter(Boolean))
    ).slice(0, MAX_YAHOO_WS_SYMBOLS);
    this.desiredTickers = deduped;
    if (!this.isConnected || !this.ws || this.ws.readyState !== 1) return;

    const toAdd = deduped.filter((t) => !this.subscribedTickers.has(t));
    if (toAdd.length === 0) return;
    this.subscribeBatch(toAdd);
  }

  private subscribeBatch(tickers: string[]): void {
    if (!this.ws || this.ws.readyState !== 1 || tickers.length === 0) return;
    const remainingCapacity = MAX_YAHOO_WS_SYMBOLS - this.subscribedTickers.size;
    if (remainingCapacity <= 0) return;
    const capped = tickers.slice(0, remainingCapacity);
    const chunkSize = 250;
    for (let i = 0; i < capped.length; i += chunkSize) {
      const chunk = capped.slice(i, i + chunkSize);
      this.ws.send(JSON.stringify({ subscribe: chunk }));
      for (const t of chunk) this.subscribedTickers.add(t);
    }
  }

  private connect(): void {
    if (this.isStopped || typeof WebSocket === 'undefined') return;
    this.subscribedTickers.clear();

    try {
      this.ws = new WebSocket(YAHOO_WS_URL);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      if (!this.ws || this.isStopped) return;
      this.isConnected = true;
      this.reconnectDelayMs = 1000;
      if (this.desiredTickers.length > 0) {
        this.subscribeBatch(this.desiredTickers);
      }
    };

    this.ws.onmessage = (event) => {
      const raw = typeof event.data === 'string' ? event.data : '';
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as { message?: string };
        if (!parsed?.message) return;
        const tick = decodeYahooPricingMessage(parsed.message, Date.now());
        if (tick) {
          this.onTicks([tick]);
        }
      } catch {
        // ignore non-pricing control frames
      }
    };

    this.ws.onerror = () => {
      // handled in onclose
    };

    this.ws.onclose = () => {
      this.isConnected = false;
      this.ws = null;
      this.subscribedTickers.clear();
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
