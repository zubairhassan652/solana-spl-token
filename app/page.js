"use client";

import { useState } from "react";

export default function Home() {
  const [status, setStatus] = useState("");

  const mintToken = async () => {
    setStatus("Minting token via backend...");
    try {
      const res = await fetch("/api/mint-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Next Backend Token",
          symbol: "NBT",
          description: "Minted using backend API",
          image: "https://placekitten.com/200/300",
          supply: 1000,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      console.log("data", data);

      setStatus(`✅ Minted: ${data.mintAddress}`);
    } catch (err) {
      setStatus(`❌ ${err.message}`);
    }
  };

  return (
    <main style={{ padding: 40 }}>
      <h2>Backend Token Mint (Next.js)</h2>
      <button onClick={mintToken}>Mint Token</button>
      <p>{status}</p>
    </main>
  );
}
