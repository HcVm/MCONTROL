# MCONTROL 🚀

MCONTROL is a low-latency, console-free developer cockpit designed to centralize and automate local workspace utilities. It eliminates terminal friction for Git management, package scripts orchestration, database introspection, environment profiles parity auditing, and Docker container telemetry, wrapped in a premium glassmorphic interface.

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

### Local workspace

Run `pnpm dev` and open http://localhost:5173. The client connects to http://localhost:5000. The API accepts local requests directly when both the peer and host are local and the request is not forwarded. The server listens on the network and checks remote requests separately.

Browser origins default to localhost, 127.0.0.1 or [::1] on ports 5173 and 4173. Set `MCONTROL_CLIENT_ORIGINS` in the server environment to add trusted origins, separated by commas. Keep the list narrow. A local web app with access can run commands on this host.

### Remote API

Open **Settings → Access** on the host. Rotate the token and store it privately before enabling remote access. Rotating invalidates the previous token. A tunnel publishes the API and requires authentication. Use a trusted HTTPS connection with the token in the Authorization header as a bearer token. Never share this access with portfolio visitors.

Stop the tunnel and disable remote access when finished. Keep `config.json`, `server_config.json` and environment files private. The server generates local settings with remote access disabled when the file is absent. Back up local settings before switching branches.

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
