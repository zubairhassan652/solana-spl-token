export const runtime = "nodejs";

import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  clusterApiUrl,
  sendAndConfirmTransaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import {
  PROGRAM_ID as TOKEN_METADATA_PROGRAM_ID,
  createCreateMetadataAccountV3Instruction,
} from "@metaplex-foundation/mpl-token-metadata";
import * as bip39 from "bip39";
import { derivePath } from "ed25519-hd-key";
import fs from "fs";
import path from "path";
import lighthouse from "@lighthouse-web3/sdk";

// 🔐 Load wallet from mnemonic (Phantom-compatible)
async function getKeypairFromMnemonic(mnemonic, derivationPath = "m/44'/501'/0'/0'") {
  const seed = await bip39.mnemonicToSeed(mnemonic);
  const derivedSeed = derivePath(derivationPath, seed.toString("hex")).key;
  return Keypair.fromSeed(derivedSeed);
}

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    const mnemonic = process.env.SOLANA_MNEMONIC;
    const apiKey = process.env.LIGHTHOUSE_API_KEY;
    const tokenName = process.env.TOKEN_NAME;
    const tokenSymbol = process.env.TOKEN_SYMBOL;

    if (!mnemonic) throw new Error("Missing SOLANA_MNEMONIC");
    if (!apiKey) throw new Error("Missing LIGHTHOUSE_API_KEY");

    const payer = await getKeypairFromMnemonic(mnemonic);
    console.log("Public Key:", payer.publicKey.toBase58());
    
    const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

    // 💧 Airdrop 1 SOL if balance low
    const balance = await connection.getBalance(payer.publicKey);
    if (balance < 0.5 * LAMPORTS_PER_SOL) {
      console.log("💧 Airdropping 1 SOL...");
      const sig = await connection.requestAirdrop(payer.publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
    }

    // 🪙 Create token mint
    const mint = await createMint(connection, payer, payer.publicKey, null, 9);
    console.log("✅ Mint created:", mint.toBase58());

    // 🧾 Create associated token account
    const tokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mint,
      payer.publicKey
    );

    // 💰 Mint supply
    const amount = BigInt(1000) * BigInt(1_000_000_000);
    await mintTo(connection, payer, mint, tokenAccount.address, payer, amount);
    console.log("✅ Minted 1000 tokens");

    // 🖼️ Upload logo to Lighthouse
    const logoPath = path.join(process.cwd(), "public/logo.png");
    if (!fs.existsSync(logoPath)) throw new Error("Logo not found at /public/logo.png");

    console.log("📤 Uploading logo to Lighthouse...");
    const logoUpload = await lighthouse.upload(logoPath, apiKey);
    const logoCid = logoUpload.data.Hash;
    const logoUrl = `https://gateway.lighthouse.storage/ipfs/${logoCid}`;
    console.log("✅ Logo uploaded:", logoUrl);

    // 🧱 Create metadata JSON
    // const name = "MyToken";
    // const symbol = "MTK";
    const metadata = {
      tokenName,
      tokenSymbol,
      description: "A custom Solana token stored permanently on Lighthouse (Arweave-backed).",
      image: logoUrl,
      attributes: [],
      properties: {
        files: [{ uri: logoUrl, type: "image/png" }],
        category: "token",
      },
    };

    // 📦 Save metadata.json locally
    const metadataPath = path.join(process.cwd(), "metadata.json");
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

    // 📤 Upload metadata.json to Lighthouse
    console.log("📤 Uploading metadata.json to Lighthouse...");
    const metadataUpload = await lighthouse.upload(metadataPath, apiKey);
    const metadataCid = metadataUpload.data.Hash;
    const metadataUri = `https://gateway.lighthouse.storage/ipfs/${metadataCid}`;
    console.log("✅ Metadata uploaded:", metadataUri);

    // 🧩 Add metadata to Solana mint
    const metadataPDA = PublicKey.findProgramAddressSync(
      [
        Buffer.from("metadata"),
        TOKEN_METADATA_PROGRAM_ID.toBuffer(),
        mint.toBuffer(),
      ],
      TOKEN_METADATA_PROGRAM_ID
    )[0];

    const metadataTx = new Transaction().add(
      createCreateMetadataAccountV3Instruction(
        {
          metadata: metadataPDA,
          mint,
          mintAuthority: payer.publicKey,
          payer: payer.publicKey,
          updateAuthority: payer.publicKey,
        },
        {
          createMetadataAccountArgsV3: {
            data: {
              name,
              symbol,
              uri: metadataUri,
              sellerFeeBasisPoints: 0,
              creators: null,
              collection: null,
              uses: null,
            },
            isMutable: true,
            collectionDetails: null,
          },
        }
      )
    );

    const txSig = await sendAndConfirmTransaction(connection, metadataTx, [payer]);
    console.log("✅ Metadata account created:", txSig);

    return res.status(200).json({
      success: true,
      mintAddress: mint.toBase58(),
      metadataUri,
      logoUrl,
      metadataTx: txSig,
      tokenAccount: tokenAccount.address.toBase58(),
      owner: payer.publicKey.toBase58(),
    });
  } catch (err) {
    console.error("❌ Error minting token:", err);
    return res.status(500).json({ error: err.message });
  }
}
