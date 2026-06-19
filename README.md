# Mission Control 🚀

Mission Control is a low-latency, console-free developer cockpit designed to centralize and automate local workspace utilities. It eliminates terminal friction for Git management, package scripts orchestration, database introspection, environment profiles parity auditing, and Docker container telemetry, wrapped in a premium glassmorphic interface.

---

## 🏗️ Getting Started & Installation

### Prerequisites
Before running the system, ensure you have the following installed on your host system:
- **Node.js** v20.0 or higher
- **pnpm** (preferred package manager)
- **Git CLI** (added to your system PATH)
- **Docker Engine** (optional, for Docker cockpit integration)

### Installation Steps
1. Clone the project repository and navigate into the workspace directory:
   ```bash
   cd MCONTROL
   ```
2. Install dependencies for the orchestrator, client, and server packages:
   ```bash
   pnpm install
   pnpm -C server install
   pnpm -C client install
   ```

---

## 🎛️ Execution Modes

### 1. Local Mode (Localhost Loopback)
In Local Mode, the dashboard runs entirely on your local machine and accepts connections only from the localhost loopback interface.

To start both the client and server concurrently:
```bash
pnpm dev
```
- **Vite Client Dashboard:** `http://localhost:5173`
- **Express Backend Core:** `http://localhost:5000`

---

### 2. Tunnel Mode (Secure Remote Control)
Tunnel Mode allows you to share or inspect your local workspace cockpit securely from external devices (e.g. mobile devices, client presentations, remote environments) without port-forwarding routers.

```
External Device ──► public localtunnel URL ──► localhost:5000 ──► Bearer Auth Middleware (timingSafeEqual)
                                                                            │
                                                                   [Token valid? Yes]
                                                                            │
                                                                            ▼
                                                                 Allow shell / git access
```

#### How to configure and use Secure Tunnels:
1. Navigate to the **Settings** tab on the left sidebar.
2. In the **Remote Control Settings** panel:
   - Toggle **Enable Remote Access** to **Active**.
   - Click the **Regenerate Access Token** button. 
   - **IMPORTANT:** Copy the plaintext high-entropy Bearer token displayed on the screen. It is cached strictly in memory and will never be shown in plain text again (stored only as a SHA-256 hash on disk).
3. Toggle **Enable Secure Tunneling** to **Active**.
4. The backend will spawn a `localtunnel` background daemon process forwarding port 5000, parse out the secure public URL, and display it inside the settings HUD (e.g. `https://cool-dev-cockpit.loca.lt`).
5. Open that public URL on your external device.
6. The cockpit will load and present a **Visual Access Gateway Login Overlay**. Input your Bearer token and click **Unlock Cockpit** to authenticate and save the token securely inside your remote browser's LocalStorage.

---

## 🚀 Technical Features Breakdown

### 1. Git Pipeline & Delta Staging
- **Annotated Releases:** Review local commit history, check remote tags, create annotated version releases, and push them to origins.
- **Submodules Dashboard:** Visualizes git submodule commit tree offsets and runs initialization loops (`git submodule update --init --recursive`).
- **Line-by-Line Staging:** Inside the visual Git Diff modal, select specific line checkboxes to stage code incrementally:
  `git apply --cached --recount --whitespace=nowarn <patch>`

### 2. Environment Variables Matrix & Security Scanner
- **Profiles Parity:** Audits variables side-by-side (e.g. `.env.development` vs `.env.production`) to highlight missing values and sync keys with a single click.
- **Active Secret Auditor:** Runs heuristics verifying if env files are listed inside `.gitignore`, audits credentials strength, flags placeholder values, and checks SSL protocol enforcement.

### 3. Database Explorer & ERD Visualizer
- **Tables Browser:** Read/Write records, execute queries, and modify tables via an interactive console.
- **ERD Schema Introspection:** Generates an Entity-Relationship Diagram (ERD) mapping table models and identifying database relationships using suffix heuristics (`userId` / `user_id` $\rightarrow$ `users` table).

### 4. Background Script Runner & Unified Logs
- **Custom Scripts Runner:** Execute node tasks, build configurations, or custom CLI shell pipelines with command history tracking.
- **Unified Logger:** Stream chronological stderr/stdout logs from all processes into a single unified terminal tab.

### 5. Docker Cockpit
- **Container Telemetry:** Queries local container metrics (status flags, mapped images, ports).
- **Log Streaming:** Tails logs dynamically for active containers.
- **Daemon Signals:** Triggers lifecycle operations (Start, Stop, Restart) from the GUI.

### 6. Webhooks Dispatcher & Local Listener
- **Dispatcher:** Sends custom JSON payloads to targeted urls, auditing latencies, headers, and response bodies.
- **Wildcard Listener:** Intercepts incoming HTTP requests at `POST /api/webhooks/listener*` and caches request data in an in-memory queue to inspect payload bodies locally.
