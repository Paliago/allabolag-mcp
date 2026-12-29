# allabolag-mcp

A fast, standalone **Model Context Protocol (MCP)** server for Swedish company, financial, and board data from [allabolag.se](https://www.allabolag.se/).

Written in pure [Blood](https://blood-lang.org/) and distributed as prebuilt ~1.7 MB native binaries with zero external runtime dependencies. Instead of relying on Allabolag's paid API or brittle CSS scraping, it fetches public Allabolag pages over Blood's native HTTP/1.1 + TLS 1.3 client and parses the structured Next.js `__NEXT_DATA__` JSON payload directly.

## Quick Start (No Compiler Required)

### Option 1: `npx` (Recommended)

Add this to your MCP client config — works out of the box on **macOS (Apple Silicon)**, **Linux (x64 & ARM64)**, and **Windows x64 (experimental)**:

```json
{
  "mcpServers": {
    "allabolag": {
      "command": "npx",
      "args": ["-y", "allabolag-mcp"]
    }
  }
}
```

On first run, the lightweight `allabolag-mcp` launcher downloads the prebuilt binary for your OS/architecture from GitHub Releases, verifies its SHA-256 checksum, and caches it locally.

### Option 2: Direct Binary Install (No Node.js Required)

**macOS (Apple Silicon) & Linux (x64 / ARM64):**
```bash
curl -fsSL https://raw.githubusercontent.com/Paliago/allabolag-mcp/main/install.sh | sh
```

**Windows x64 *(experimental)*:**
```powershell
irm https://raw.githubusercontent.com/Paliago/allabolag-mcp/main/install.ps1 | iex
```

Then point your MCP client at the installed binary:
```json
{
  "mcpServers": {
    "allabolag": {
      "command": "allabolag-mcp",
      "args": []
    }
  }
}
```

> **Note on platform support:** Prebuilt binaries are provided for macOS ARM64 (`darwin-arm64`), Linux x64 (`linux-x64`), Linux ARM64 (`linux-arm64`), and Windows x64 (`windows-x64`). Native Windows support is currently **experimental** (matching Blood's experimental Windows toolchain); if you hit issues on Windows, WSL with the Linux binary is fully supported.

## Where to Put the Config

- **Antigravity:** `~/.gemini/config/mcp_config.json`
- **Cursor:** `.cursor/mcp.json` or `~/.cursor/mcp.json`
- **Claude Desktop:** `claude_desktop_config.json`

## Features

- **Full company & board graph traversal** — search companies or people, inspect company profiles, financials, and boards, and hop from any board member (`Person ID`) to all of their other companies and co-directors.
- **Single standalone native binary** — fast startup, no Python or browser automation required.
- **Dual MCP spec compatibility** — supports both classic handshake clients (`initialize` / `notifications/initialized` / `tools/list` / `tools/call` across `2024-11-05` through `2025-11-25`) and the stateless `2026-07-28` MCP specification (`server/discover` and stateless tool calls).
- **Zero-FFI JSON-RPC 2.0** over `stdio` using Blood's first-party `jsonrpc` package.
- **Explicit capability-scoped dependencies** — `package.blood` declares exact capabilities for `http`, `tls`, and `jsonrpc`.

## Tools

| Tool | Description | Arguments |
| --- | --- | --- |
| `search_companies` | Search Swedish companies by name, keyword, industry, or org.nr (includes contact Person ID and notes matching people/inactive hits) | `query` (required), `page` (default `1`), `limit` (default `10`, max `25`) |
| `search_people` | Search Swedish board members, CEOs, and business persons by name to get their Person ID and role count | `query` (required), `page` (default `1`), `limit` (default `10`, max `25`) |
| `get_company` | Full company profile: legal name, status, domicile (säte), tax registrations (VAT, employer, F-skatt), remarks, addresses, contact info, SNI/NACE industries, purpose, corporate structure, shareholders, and recent filings | `orgnr` (required: 10-digit org.nr like `556703-7485` or `5567037485`, or an allabolag.se path) |
| `get_company_financials` | Multi-year annual financial statements and key ratios (revenue, operating profit, EBITDA, net profit, profit margin, assets, equity, cash & bank, solidity, liquidity, ROE, ROA, employees, salaries), with optional consolidated group accounts (`koncernredovisning`) | `orgnr` (required), `years` (default `5`), `consolidated` (boolean, default `false`) |
| `get_company_board` | Board members, management, auditors (`Revision`), Person IDs, signatory rules (`Firmateckning`), and procuration (`Prokura`) | `orgnr` (required) |
| `get_person` | Person profile with all company roles (including org.nr and latest revenue/margin), ownerships, and co-director connections with Person IDs | `person_id` (required: numeric ID like `10059979` or `/befattning/...` path), `max_connections` (default `20`, max `100`) |

## Build From Source

If you want to hack on the server or build locally, install the [Blood](https://blood-lang.org/) compiler:

```bash
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"
```

Then check, test, and build:

```bash
blood check
blood lint src/
blood test
mkdir -p bin
blood build allabolag_mcp.main -o ./bin/allabolag-mcp --release
```

## Quick Manual Test (stdio)

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"cli","version":"1.0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_companies","arguments":{"query":"Elva Group","limit":3}}}' \
  | ./bin/allabolag-mcp
```

## Project Structure

- `package.blood` — Blood package manifest and capability grants (`http`, `jsonrpc`).
- `src/allabolag.blood` — URL encoding, org.nr / person ID normalization, HTTPS fetcher, `__NEXT_DATA__` extractor, and JSON cursor formatters.
- `src/mcp.blood` — MCP JSON-RPC 2.0 router (`initialize`, `ping`, `server/discover`, `tools/list`, `tools/call`).
- `src/main.blood` — `stdio` newline-delimited transport loop and service wiring.
- `src/allabolag_tests.blood` — Offline unit and protocol tests.
- `npm/` — Zero-dependency `allabolag-mcp` npm launcher (`npx -y allabolag-mcp`).
- `install.sh` / `install.ps1` — Direct binary installers for macOS/Linux and Windows.
- `.github/workflows/` — CI and multi-platform release + npm publish workflows.

## Releasing

Push a version tag (e.g. `git tag v0.2.0 && git push origin v0.2.0`) to trigger `.github/workflows/release.yml`, which builds binaries for all platforms, creates a GitHub Release with SHA-256 checksums, and publishes `allabolag-mcp` to npm via **Trusted Publishing (OIDC)** (no long-lived `NPM_TOKEN` secret required).

## Notes

- Allabolag's public web pages embed Next.js `__NEXT_DATA__` JSON; if Allabolag changes its frontend data shape in the future, only the cursor paths in `src/allabolag.blood` need updating.
- Blood's `pkg/tls` is currently marked pre-alpha by the Blood team, which is suitable for local read-only MCP tooling against public web pages.
