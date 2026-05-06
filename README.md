# 🛡️ Decentralized Contributor Identity Verification

A GitHub App that enforces **decentralized identity (DID) verification** on pull requests using the [Heka Identity Platform](https://github.com/hiero-ledger/heka-identity-platform). Instead of relying on email-based trust, contributors prove their identity by presenting a **Verifiable Credential** from a self-sovereign wallet — mitigating impersonation and supply-chain risks in open-source projects.

---

## ✨ How It Works

```
┌──────────────┐     webhook      ┌──────────────┐    OID4VP     ┌───────────────────┐
│   GitHub PR  │ ──────────────▶  │   Backend    │ ◀──────────▶  │  Heka Identity    │
│  (Check Run) │                  │  (Probot)    │               │  Service           │
└──────────────┘                  └──────┬───────┘               └───────────────────┘
                                         │                                ▲
                                         │ session                        │ VP
                                         ▼                                │
                                  ┌──────────────┐    QR scan    ┌───────────────────┐
                                  │   Frontend   │ ─────────────▶│   Heka Wallet     │
                                  │  (Next.js)   │               │   (Mobile App)    │
                                  └──────────────┘               └───────────────────┘
```

1. A contributor opens or updates a **Pull Request**.
2. The **GitHub App** (Probot) receives the webhook and creates an `in_progress` **Check Run**, linking to a verification page.
3. The contributor visits the **verification frontend** and scans a **QR code** with their **Heka Wallet**.
4. The wallet presents a **Verifiable Credential** via the **OID4VP** protocol to the Heka Identity Service.
5. On successful verification, the backend marks the Check Run as ✅ **success** and caches the contributor's DID for future PRs.

---

## 🏗️ Architecture

| Component | Stack | Port | Description |
|-----------|-------|------|-------------|
| **Backend** | Node.js · Probot · Express · Prisma (SQLite) | `3005` (Probot) / `3007` (API) | GitHub App webhook handler + custom REST API for verification sessions |
| **Frontend** | Next.js · React · QRCode.react | `3004` | Verification UI — displays QR code and polls for completion |
| **Heka Identity Service** | NestJS (external) | `3000` | DID/VC issuer & verifier — handles OID4VP verification sessions |
| **Heka Wallet** | React Native (external) | — | Mobile wallet for storing and presenting Verifiable Credentials |

---

## 📦 Project Structure

```
.
├── apps/
│   ├── backend/               # Probot GitHub App + Express API
│   │   ├── src/index.ts       # Main application logic
│   │   ├── prisma/            # Prisma schema & SQLite database
│   │   └── .env               # Backend environment variables (not committed)
│   └── frontend/              # Next.js verification UI
│       └── src/app/verify/    # QR code verification page
├── heka-identity-platform/    # Heka Identity Service (git submodule / vendored)
│   ├── heka-identity-service/ # NestJS identity backend
│   ├── heka-auth-service/     # Auth service for Heka
│   └── heka-wallet/           # React Native mobile wallet
└── package.json               # Root workspace with concurrently dev script
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** ≥ 18
- **npm** ≥ 9
- A registered [GitHub App](https://docs.github.com/en/apps/creating-github-apps) with `checks:write` and `pull_requests:read` permissions
- [Smee.io](https://smee.io/) channel for local webhook delivery
- **Heka Identity Service** running locally (see [heka-identity-platform docs](./heka-identity-platform/README.md))

### 1. Clone the Repository

```bash
git clone https://github.com/Kaustubh2k5/Decentralised-ID-Verification-for-github.git
cd Decentralised-ID-Verification-for-github
```

### 2. Install Dependencies

```bash
# Root (installs concurrently)
npm install

# Backend
cd apps/backend && npm install

# Frontend
cd ../frontend && npm install
```

### 3. Configure Environment

Create `apps/backend/.env`:

```env
PORT=3005
WEBHOOK_PROXY_URL=https://smee.io/<your-channel-id>
APP_ID=<your-github-app-id>
PRIVATE_KEY="<your-github-app-private-key>"
WEBHOOK_SECRET=<your-webhook-secret>

IDENTITY_SERVICE_URL=http://localhost:3000
IDENTITY_SERVICE_ACCESS_TOKEN=<your-heka-jwt-token>
```

### 4. Initialize the Database

```bash
cd apps/backend
npx prisma generate
npx prisma db push
```

### 5. Start the Heka Identity Service

Follow the instructions in [`heka-identity-platform/heka-identity-service/`](./heka-identity-platform/heka-identity-service/) to start the service on port `3000`.

### 6. Run Everything

From the project root:

```bash
npm run dev
```

This uses `concurrently` to start:
- **Backend** (Probot + API) on ports `3005` / `3007`
- **Frontend** (Next.js) on port `3004`
- **Heka Identity Service** on port `3000`

---

## 🔑 Database Schema

The backend uses **Prisma with SQLite** for lightweight local storage:

| Model | Purpose |
|-------|---------|
| `UserMapping` | Caches GitHub User → DID mappings so returning contributors skip re-verification |
| `VerificationSession` | Tracks each PR verification attempt (pending → success/failed) with expiry |

---

## 🔒 Security Considerations

> ⚠️ **Prototype Notice** — This project is a proof-of-concept. Do not use in production without addressing the following:

- **Private keys** and **JWT tokens** in `.env` must never be committed to version control.
- The OID4VP flow currently uses a loose presentation definition — production deployments should specify exact credential types and trusted issuers.
- The `verify-complete` endpoint should validate the VP payload server-side rather than accepting a client-supplied DID.
- HTTPS should be enforced in production (currently uses `http://localhost`).

---

## 🛠️ Tech Stack

- **[Probot](https://probot.github.io/)** — GitHub App framework for webhook handling
- **[Express](https://expressjs.com/)** — Custom API endpoints alongside Probot
- **[Prisma](https://www.prisma.io/)** — Type-safe ORM with SQLite
- **[Next.js](https://nextjs.org/)** — React framework for the verification frontend
- **[QRCode.react](https://github.com/zpao/qrcode.react)** — QR code generation for OID4VP URIs
- **[Heka Identity Platform](https://github.com/hiero-ledger/heka-identity-platform)** — Decentralized identity infrastructure (DID, VC, OID4VP)
- **[Smee.io](https://smee.io/)** — Webhook proxy for local development

---

## 📜 License

This project is licensed under the [Apache License 2.0](./heka-identity-platform/LICENSE).

---

## 🤝 Contributing

Contributions are welcome! Please open an issue or submit a pull request. Before contributing, make sure your identity is verified through the app itself 😉.
