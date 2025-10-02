import puppeteer, { Browser, Page } from 'puppeteer';

type ChatHandler = (msg: { user: string; text: string }) => void;

export class PumpfunChat {
  private browser?: Browser;
  private page?: Page;
  private interval?: NodeJS.Timeout;

  constructor(private coinUrl: string, private onMessage: ChatHandler) {}

  async start(cookie: string) {
    this.browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    this.page = await this.browser.newPage();
    await this.page.setExtraHTTPHeaders({ 'User-Agent': 'jack-bot/1.0' });
    await this.page.setCookie({ name: 'session', value: cookie, domain: 'pump.fun' });
    
    console.log('Navigating to Pump.fun page...');
    await this.page.goto(this.coinUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    console.log('Waiting for livestream chat to load...');
    // Wait for livestream to be active - look for LIVE indicator or chat interface
    try {
      await this.page.waitForFunction(() => {
        // Look for livestream indicators
        const liveIndicator = document.querySelector('[data-testid="live"], .live, [class*="live"]');
        const chatContainer = document.querySelector('[data-testid="chat"], .chat, [class*="chat"]');
        const joinChatBtn = document.querySelector('[data-testid="join-chat"], [class*="join"], button:contains("Join")');
        
        return liveIndicator || chatContainer || joinChatBtn;
      }, { timeout: 30000 });
      
      console.log('Livestream detected, waiting for chat interface...');
      await new Promise(resolve => setTimeout(resolve, 5000));
    } catch (e) {
      console.log('No livestream active yet, will keep checking...');
    }

    this.interval = setInterval(async () => {
      if (!this.page) return;
      try {
        const messages = await this.page.evaluate(() => {
          // Try multiple selectors for Pump.fun livestream chat messages
          const selectors = [
            // Common chat message selectors
            '[data-chat-message]',
            '[data-message]',
            '.chat-message',
            '.message',
            '[class*="message"]',
            '[class*="chat"]',
            // Pump.fun specific patterns
            '[data-testid*="message"]',
            '[data-testid*="chat"]',
            // Generic patterns for livestream chat
            'div[role="listitem"]',
            'li[role="listitem"]',
            // Look for any div/span with user info and text
            'div:has(> span:first-child)',
            'span:has(> span:first-child)'
          ];
          
          let nodes: HTMLElement[] = [];
          for (const sel of selectors) {
            try {
              const found = Array.from(document.querySelectorAll(sel)) as HTMLElement[];
              if (found.length > 0) {
                // Filter for elements that look like chat messages
                const chatLike = found.filter(el => {
                  const text = el.innerText || '';
                  // Skip UI elements and focus on actual chat messages
                  const skipPatterns = [
                    '©', 'Privacy', 'Terms', 'Fees', 'Revenue', 'Tech updates',
                    'New messages will appear here', 'SOL', '$0.00', '$JACK',
                    'Position', 'Trades', 'Profit/Loss', 'Profit indicator',
                    'bonding curve', 'to graduate', 'pump allows anyone',
                    'Vol 24h', 'Price', '5m', '1h', '6h'
                  ];
                  
                  const shouldSkip = skipPatterns.some(pattern => text.includes(pattern));
                  const isTimeStamp = /^\d{2}:\d{2}$/.test(text.trim());
                  const isTooShort = text.length < 3;
                  const isTooLong = text.length > 500;
                  
                  return !shouldSkip && !isTimeStamp && !isTooShort && !isTooLong;
                });
                if (chatLike.length > 0) {
                  nodes = chatLike;
                  break;
                }
              }
            } catch (e) {
              // Skip invalid selectors
            }
          }
          
          return nodes.slice(-20).map(n => {
            const text = n.innerText || n.textContent || '';
            // Try to extract username and message
            const parts = text.split(':');
            const user = parts.length > 1 ? parts[0].trim() : 'unknown';
            const message = parts.length > 1 ? parts.slice(1).join(':').trim() : text.trim();
            
            return {
              user: user,
              text: message
            };
          });
        });
        
        for (const m of messages) {
          if (m.text && m.text.trim()) {
            console.log('Chat message:', m.user, ':', m.text);
            this.onMessage(m);
          }
        }
      } catch (e) {
        console.log('Chat read error:', e);
      }
    }, 1500);
  }

  async say(text: string) {
    if (!this.page) return;
    await this.page.type('[data-chat-input]', text);
    await this.page.keyboard.press('Enter');
  }

  async stop() {
    if (this.interval) clearInterval(this.interval);
    await this.browser?.close();
  }
}

