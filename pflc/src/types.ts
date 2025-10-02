export interface PFLCOptions {
  coinUrl: string;
  session: string;
  mint?: string;
  headless?: boolean;
  log?: (level: 'debug' | 'info' | 'warn' | 'error', msg: string, data?: any) => void;
}

export interface PFLCMessage {
  platform: 'pumpfun';
  coinUrl: string;
  user: string;
  text: string;
  ts: number;
}

export type PFLCStatus =
  | { phase: 'navigating' | 'waiting_chat' | 'connected' | 'no_chat' | 'no_input'; detail?: string; ts: number };

export interface ChatClient {
  start(): Promise<void>;
  stop(): Promise<void>;
  on(event: 'message' | 'status' | 'error', handler: (payload: any) => void): void;
  say(text: string): Promise<void>;
}
