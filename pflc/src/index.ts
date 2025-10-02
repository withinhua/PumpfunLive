import puppeteer, { Browser, Page } from 'puppeteer'
import { PFLCOptions, PFLCMessage, PFLCStatus } from './types'

export class PFLCChatClient {
  private browser?: Browser
  private page?: Page
  private listeners: { [k: string]: Array<(p: any) => void> } = {}
  private poll?: NodeJS.Timeout

  constructor(private opts: PFLCOptions) {}

  on(event: 'message' | 'status' | 'error', handler: (payload: any) => void) {
    if (!this.listeners[event]) this.listeners[event] = []
    this.listeners[event].push(handler)
  }

  private emit(event: 'message' | 'status' | 'error', payload: any) {
    this.listeners[event]?.forEach(h => h(payload))
  }

  private log(level: 'debug'|'info'|'warn'|'error', msg: string, data?: any) {
    this.opts.log?.(level, msg, data)
  }

  async start() {
    const { coinUrl, session, headless = true } = this.opts
    this.emit('status', <PFLCStatus>{ phase: 'navigating', ts: Date.now() })
    this.browser = await puppeteer.launch({ headless, args: ['--no-sandbox','--disable-setuid-sandbox'] })
    this.page = await this.browser.newPage()
    await this.page.setExtraHTTPHeaders({ 'User-Agent': 'pflc/1.0' })
    await this.page.setCookie({ name: 'session', value: session, domain: 'pump.fun' })
    await this.page.goto(coinUrl, { waitUntil: 'domcontentloaded', timeout: 120000 })

    // Wait for chat to appear or LIVE indicator
    try {
      await this.page.waitForFunction(() => {
        const live = document.querySelector('[data-testid="live"], .live, [class*="live"]')
        const chat = document.querySelector('[data-testid*="chat"], [class*="chat"]')
        return !!(live || chat)
      }, { timeout: 30000 })
      this.emit('status', <PFLCStatus>{ phase: 'connected', ts: Date.now() })
    } catch {
      this.emit('status', <PFLCStatus>{ phase: 'waiting_chat', ts: Date.now() })
    }

    this.poll = setInterval(async () => {
      if (!this.page) return
      try {
        const messages = await this.page.evaluate(() => {
          const selectors = [
            '[data-chat-message]', '[data-message]', '.chat-message', '.message', '[class*="message"]', '[class*="chat"]',
            '[data-testid*="message"]', '[data-testid*="chat"]', 'div[role="listitem"]', 'li[role="listitem"]'
          ]
          let nodes: HTMLElement[] = []
          for (const sel of selectors) {
            const found = Array.from(document.querySelectorAll(sel)) as HTMLElement[]
            if (found.length) { nodes = found; break }
          }
          const skip = ['Privacy','Terms','Revenue','New messages will appear here','Vol 24h','Price']
          return nodes.slice(-40).map(n => (n.innerText||'').trim()).filter(t => t && !skip.some(s => t.includes(s)))
        })
        for (const text of messages) {
          const parts = text.split(':')
          const user = parts.length > 1 ? parts[0].trim() : 'unknown'
          const msg: PFLCMessage = { platform: 'pumpfun', coinUrl, user, text: parts.slice(1).join(':').trim() || text, ts: Date.now() }
          this.emit('message', msg)
        }
      } catch (e:any) {
        this.emit('error', { message: e?.message || String(e), ts: Date.now() })
      }
    }, 1200)
  }

  async say(text: string) {
    if (!this.page) return
    try {
      const sel = '[data-chat-input], textarea, input[type=text]'
      const has = await this.page.
      if (!has) { this.emit('status', <PFLCStatus>{ phase: 'no_input', ts: Date.now() }); return }
      await this.page.type(sel, text)
      await this.page.keyboard.press('Enter')
    } catch (e:any) {
      this.emit('error', { message: e?.message || String(e), ts: Date.now() })
    }
  }

  async stop() {
    if (this.poll) clearInterval(this.poll)
    await this.browser?.close()
  }
}

export default PFLCChatClient
