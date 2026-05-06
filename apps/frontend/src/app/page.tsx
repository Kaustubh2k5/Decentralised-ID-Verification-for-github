import Link from "next/link";
import { ShieldCheck, Key } from "lucide-react";

export default function Home() {
  return (
    <main className="container">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
          <ShieldCheck size={48} />
        </div>
        
        <h1>Contributor Identity</h1>
        <p>Verify your decentralized identity to contribute to the Hiero ecosystem.</p>
        
        <Link href="/verify" className="btn btn-primary">
          <Key className="icon" />
          Connect Identity
        </Link>
      </div>
    </main>
  );
}
