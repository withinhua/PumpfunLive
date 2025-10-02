import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { hasRequiredHold } from './holder.js';
import { PumpfunChat } from './chatPumpfun.js';

const PORT = Number(process.env.PORT || 4000);
const MIN_HOLD = Number(process.env.MIN_HOLD || 50000);
const COIN_URL = process.env.COIN_URL || 'https://pump.fun/coin/6xqNCAy8Joo3X6xJSQB91APonrQ8skqq3kvLMTZasRKo';
const PUMPFUN_SESSION = process.env.PUMPFUN_SESSION || '';

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

type Player = { wallet: string; name?: string };
let players: Player[] = [];
let roundOpen = true;
let currentVotes: Record<string, 'hit' | 'stand'> = {};

const JOIN_WINDOW_MS = 20000;
const VOTE_WINDOW_MS = 8000;

function resetForNextRound() {
  players = [];
  currentVotes = {};
  roundOpen = true;
  io.emit('round', { phase: 'join', endsInMs: JOIN_WINDOW_MS });
  setTimeout(() => startVotingPhase(), JOIN_WINDOW_MS);
}

function startVotingPhase() {
  roundOpen = false;
  currentVotes = {};
  io.emit('round', { phase: 'vote', endsInMs: VOTE_WINDOW_MS, players });
  setTimeout(() => resolveVotes(), VOTE_WINDOW_MS);
}

function resolveVotes() {
  const counts = Object.values(currentVotes).reduce(
    (acc, v) => { acc[v]++; return acc; },
    { hit: 0, stand: 0 } as { hit: number; stand: number }
  );
  const decision = counts.hit >= counts.stand ? 'hit' : 'stand';
  io.emit('decision', { counts, decision });
  // Placeholder for blackjack engine step; for now just loop rounds
  setTimeout(() => resetForNextRound(), 2000);
}

async function handleCommand(userWallet: string, userName: string | undefined, text: string) {
  const lower = text.trim().toLowerCase();

  if (lower.startsWith('!join')) {
    if (!roundOpen) return { ok: false, reason: 'join_closed' };
    const hold = await hasRequiredHold(userWallet, MIN_HOLD);
    if (!hold.ok) return { ok: false, reason: 'insufficient_hold', balance: hold.balance };
    if (!players.find(p => p.wallet === userWallet)) {
      players.push({ wallet: userWallet, name: userName });
      io.emit('joined', { wallet: userWallet, name: userName });
    }
    return { ok: true };
  }

  if (lower === '!hit' || lower === '!stand') {
    if (roundOpen) return { ok: false, reason: 'not_in_vote_phase' };
    currentVotes[userWallet] = lower.substring(1) as 'hit' | 'stand';
    io.emit('vote', { wallet: userWallet, name: userName, vote: currentVotes[userWallet] });
    return { ok: true };
  }

  return { ok: false, reason: 'unknown_command' };
}

app.get('/health', (_req, res) => res.json({ ok: true }));

app.post('/command', async (req, res) => {
  const { userWallet, userName, text } = req.body as { userWallet: string; userName?: string; text: string };
  if (!userWallet || !text) return res.status(400).json({ error: 'missing userWallet or text' });
  const result = await handleCommand(userWallet, userName, text);
  res.json(result);
});

io.on('connection', socket => {
  socket.emit('state', { players, roundOpen });
});

httpServer.listen(PORT, async () => {
  console.log(`Server listening on ${PORT}`);
  if (PUMPFUN_SESSION) {
    const chat = new PumpfunChat(COIN_URL, async msg => {
      if (!msg.text || !msg.text.startsWith('!')) return;
      
      console.log('Processing command:', msg.user, ':', msg.text);
      
      // For now, map chat username to wallet address
      // In production, you'd want a proper wallet linking system
      const walletMap: Record<string, string> = {
        'FNUiaz': 'FNUiazS8MYUrQpEhnPYb2kcRUc65hoNWv2vnDHHPqH' // Your wallet from the JWT
      };
      
      const userWallet = walletMap[msg.user] || msg.user;
      
      try {
        const result = await handleCommand(userWallet, msg.user, msg.text);
        console.log('Command result:', result);
        
        // Post result back to chat if needed
        if (result.reason) {
          await chat.say(`@${msg.user} ${result.reason}`);
        }
      } catch (error) {
        console.error('Command error:', error);
      }
    });
    await chat.start(PUMPFUN_SESSION);
  }
  resetForNextRound();
});

