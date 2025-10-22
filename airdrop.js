import { Connection, PublicKey, clusterApiUrl, LAMPORTS_PER_SOL } from "@solana/web3.js";

async function airdropSol() {
  const connection = new Connection("http://127.0.0.1:8899", "confirmed");


  // Replace this with your wallet's public address
  const publicKey = new PublicKey("EEjDZzBiS1g1ZAFmNip9DanM7nqBVCHsNiDW3bLXeV5p");

  console.log("Requesting airdrop of 2 SOL to:", publicKey.toBase58());

  const signature = await connection.requestAirdrop(publicKey, 2 * LAMPORTS_PER_SOL);
  await connection.confirmTransaction(signature, "confirmed");

  const balance = await connection.getBalance(publicKey);
  console.log("✅ New balance:", balance / LAMPORTS_PER_SOL, "SOL");
}

airdropSol().catch(console.error);
