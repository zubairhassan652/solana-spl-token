// pages/api/transfer-token.js
export const runtime = "nodejs";

import {
  Connection,
  Keypair,
  clusterApiUrl,
  PublicKey,
} from "@solana/web3.js";
import {
  getOrCreateAssociatedTokenAccount,
  transfer,
  getMint,
} from "@solana/spl-token";
import * as bip39 from "bip39";
import { derivePath } from "ed25519-hd-key";


// ✅ Helper: Load wallet from mnemonic + derivation path
async function getKeypairFromMnemonic(mnemonic, derivationPath = "m/44'/501'/0'/0'") {
  const seed = await bip39.mnemonicToSeed(mnemonic);
  const derivedSeed = derivePath(derivationPath, seed.toString("hex")).key;
  return Keypair.fromSeed(derivedSeed);
}

export default async function handler(req, res) {
  try {
    if (req.method !== "POST")
      return res.status(405).json({ error: "Method not allowed" });

    const { mintAddress, toPublicKey, amount } = req.body;
    if (!mintAddress || !toPublicKey || !amount)
      return res.status(400).json({ error: "Missing required fields" });

    // 🔑 Load your wallet (payer / mint authority)
    const mnemonic = process.env.SOLANA_MNEMONIC;
    if (!mnemonic) throw new Error("Missing SOLANA_MNEMONIC in environment");

    // ✅ Load wallet using derivation path (Phantom-compatible)
    const payer = await getKeypairFromMnemonic(mnemonic, "m/44'/501'/0'/0'");
    console.log("Public Key:", payer.publicKey.toBase58());
    
    const connection = new Connection(clusterApiUrl("devnet"), "confirmed");
    const mintPubkey = new PublicKey(mintAddress);
    const recipientPubkey = new PublicKey(toPublicKey);

    // ✅ Get mint info (for decimals)
    const mintInfo = await getMint(connection, mintPubkey);

    // ✅ Get or create ATA for sender
    const fromTokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mintPubkey,
      payer.publicKey
    );

    // ✅ Get or create ATA for receiver
    const toTokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mintPubkey,
      recipientPubkey
    );

    // ✅ Convert amount to smallest units
    const rawAmount = BigInt(amount) * BigInt(10 ** mintInfo.decimals);

    // ✅ Transfer tokens
    const txSig = await transfer(
      connection,
      payer,
      fromTokenAccount.address,
      toTokenAccount.address,
      payer.publicKey,
      rawAmount
    );

    console.log(`✅ Transferred ${amount} tokens to ${toPublicKey}`);
    return res.status(200).json({
      success: true,
      txSig,
      from: fromTokenAccount.address.toBase58(),
      to: toTokenAccount.address.toBase58(),
      amount,
      decimals: mintInfo.decimals,
    });
  } catch (err) {
    console.error("❌ Error transferring token:", err);
    return res.status(500).json({ error: err.message });
  }
}
