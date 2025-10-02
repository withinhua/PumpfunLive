import { Connection, PublicKey } from '@solana/web3.js';

const RPC_URL = process.env.RPC_URL as string;
const JACK_MINT = process.env.JACK_MINT as string;

if (!RPC_URL || !JACK_MINT) {
  throw new Error('Missing RPC_URL or JACK_MINT env');
}

const connection = new Connection(RPC_URL, 'confirmed');

export async function getMintBalance(owner: string, mint: string): Promise<number> {
  const ownerKey = new PublicKey(owner);
  const mintKey = new PublicKey(mint);
  const tokenAccounts = await connection.getParsedTokenAccountsByOwner(ownerKey, { mint: mintKey });
  let balance = 0;
  for (const { account } of tokenAccounts.value) {
    const info: any = (account as any).data.parsed.info;
    const amount = Number(info.tokenAmount.amount) / Math.pow(10, info.tokenAmount.decimals);
    balance += amount;
  }
  return balance;
}

export async function hasRequiredHold(owner: string, minHold: number): Promise<{ ok: boolean; balance: number }>{
  const balance = await getMintBalance(owner, JACK_MINT);
  return { ok: balance >= minHold, balance };
}


