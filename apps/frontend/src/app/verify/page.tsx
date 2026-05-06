"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import axios from "axios";
import { CheckCircle2, XCircle, Loader2, QrCode } from "lucide-react";

function VerifyContent() {
  const searchParams = useSearchParams();
  const pr = searchParams.get("pr");
  const repo = searchParams.get("repo");

  const [session, setSession] = useState<any>(null);
  const [authRequestUrl, setAuthRequestUrl] = useState<string>("");
  const [hekaSessionId, setHekaSessionId] = useState<string>("");
  const [status, setStatus] = useState<"loading" | "qr" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  const backendUrl = "http://localhost:3007";

  useEffect(() => {
    if (!pr || !repo) {
      setStatus("error");
      setErrorMsg("Missing PR or Repo parameters.");
      return;
    }
    
    // 1. Fetch Session
    axios.get(`${backendUrl}/session?pr=${pr}&repo=${repo}`)
      .then((res) => {
        setSession(res.data);
        return res.data;
      })
      .then((sess) => {
        // 2. Request Verification QR (OID4VP)
        return axios.post(`${backendUrl}/verification-request`, { sessionId: sess.id });
      })
      .then((res) => {
        setAuthRequestUrl(res.data.authorizationRequest);
        setHekaSessionId(res.data.hekaSessionId);
        setStatus("qr");
      })
      .catch((err) => {
        setStatus("error");
        setErrorMsg(err.response?.data?.error || "Failed to initialize verification session.");
      });
  }, [pr, repo]);

  // Polling for success
  useEffect(() => {
    if (status !== "qr" || !session || !hekaSessionId) return;

    const interval = setInterval(() => {
      // Complete the verification flow. The backend checks Heka for ResponseVerified.
      axios.post(`${backendUrl}/verify-complete`, {
        sessionId: session.id,
        did: "did:peer:mocked-for-now", // We don't extract the actual DID from the VP natively in this prototype unless we hook into the VP payload. The DID will be updated in the DB cache.
        hekaSessionId
      })
      .then((res) => {
        if (res.data.success) {
          setStatus("success");
          clearInterval(interval);
        }
      })
      .catch((err) => {
        // 400 means not fully verified yet, keep polling
        if (err.response?.status !== 400) {
          console.error("Error polling:", err);
        }
      });
    }, 2000);

    return () => clearInterval(interval);
  }, [status, session, hekaSessionId]);

  return (
    <main className="container">
      <div className="card">
        {status === "loading" && (
          <div>
            <div className="loading-spinner"></div>
            <h2>Initializing...</h2>
            <p>Connecting to Heka Identity Service</p>
          </div>
        )}

        {status === "qr" && (
          <div>
            <div className="status-badge status-pending">
              Waiting for Signature
            </div>
            <h2>Scan with Heka Wallet</h2>
            <p>Please open your Heka Wallet app and scan the QR code to verify your identity as a contributor for <strong>{repo}#{pr}</strong>.</p>
            
            <div className="qr-container">
              {authRequestUrl ? (
                <QRCodeSVG value={authRequestUrl} size={256} level="H" />
              ) : (
                <QrCode size={256} color="#eee" />
              )}
            </div>

            <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              After scanning, approve the presentation request in your wallet.
            </p>
          </div>
        )}

        {status === "success" && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem', color: 'var(--success-color)' }}>
              <CheckCircle2 size={64} />
            </div>
            <h2>Identity Verified!</h2>
            <p>Your decentralized identity has been successfully verified. The GitHub check run for your PR has been approved.</p>
            
            <a href={`https://github.com/${repo}/pull/${pr}`} className="btn btn-primary" style={{ marginTop: '1rem' }}>
              Return to GitHub
            </a>
          </div>
        )}

        {status === "error" && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem', color: 'var(--error-color)' }}>
              <XCircle size={64} />
            </div>
            <h2>Verification Failed</h2>
            <p>{errorMsg}</p>
            <button className="btn btn-secondary" onClick={() => window.location.reload()}>
              Try Again
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function Verify() {
  return (
    <Suspense fallback={<div className="container"><div className="loading-spinner"></div></div>}>
      <VerifyContent />
    </Suspense>
  );
}
