# allabolag-mcp-blood

A fast, standalone **Model Context Protocol (MCP)** server for [allabolag.se](https://www.allabolag.se/), written in **100% pure [Blood](https://blood-lang.org/)** with zero external runtime dependencies.

Instead of relying on Allabolag's paid API or brittle CSS selectors, it fetches public Allabolag pages over Blood's native HTTP/1.1 + TLS 1.3 client (`http`) and extracts the structured Next.js `__NEXT_DATA__` JSON payload directly using `std.json.Cursor`.

## Features

- **Pure Blood, single ~1.6 MB native binary** — no Node.js, Python, or curl subprocesses required.
- **Dual MCP spec compatibility** — supports both classic handshake clients (`initialize` / `notifications/initialized` / `tools/list` / `tools/call` across `2024-11-05` through `2025-11-25`) and the stateless `2026-07-28` MCP specification (`server/discover` and stateless tool calls).
- **Zero-FFI JSON-RPC 2.0** over `stdio` using Blood's first-party `jsonrpc` package.
- **Explicit capability-scoped dependencies** — `package.blood` declares exact capabilities for `http`, `tls`, and `jsonrpc`.

## Tools

| Tool | Description | Arguments |
| --- | --- | --- |
| `search_companies` | Search Swedish companies by name, keyword, industry, or org.nr | `query` (required), `page` (default `1`), `limit` (default `10`, max `25`) |
| `get_company` | Full company profile: legal name, status, tax registrations (VAT, employer, F-skatt), addresses, contact info, SNI/NACE industries, purpose, corporate structure, recent filings | `orgnr` (required: 10-digit org.nr like `556703-7485` or `5567037485`, or an allabolag.se path) |
| `get_company_financials` | Multi-year annual financial statements and key ratios (net turnover, operating profit, EBITDA, net profit, profit margin, total assets, equity, cash & bank, solidity, liquidity, ROE, ROA, employees, salaries) | `orgnr` (required), `years` (default `5`) |
| `get_company_board` | Board members, management, auditors (`Revision`), and signatory rules (`Firmateckning`) | `orgnr` (required) |

## Prerequisites

Install the [Blood](https://blood-lang.org/) compiler:

```bash
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"
```

## Build & Test

```bash
# Typecheck, lint, and run unit tests
blood check
blood lint src/
blood test

# Build optimized standalone binary
mkdir -p bin
blood build allabolag_mcp_blood.main -o ./bin/allabolag-mcp --release
```

## MCP Client Configuration

### Antigravity (`~/.gemini/config/mcp_config.json`)

```json
{
  "mcpServers": {
    "allabolag": {
      "command": "/Users/alvinjohansson/code/personal/allabolag-mcp-blood/bin/allabolag-mcp",
      "args": []
    }
  }
}
```

### Cursor / Claude Desktop

Add the same `allabolag` entry under `"mcpServers"` in `.cursor/mcp.json` or `claude_desktop_config.json`.

## Quick Manual Test (stdio)

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"cli","version":"1.0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_companies","arguments":{"query":"Spotify","limit":3}}}' \
  | ./bin/allabolag-mcp
```

## Project Structure

- `package.blood` — Blood package manifest and capability grants (`http`, `jsonrpc`).
- `src/allabolag.blood` — URL encoding, org.nr normalization, HTTPS fetcher, `__NEXT_DATA__` extractor, and JSON cursor formatters.
- `src/mcp.blood` — MCP JSON-RPC 2.0 router (`initialize`, `ping`, `server/discover`, `tools/list`, `tools/call`).
- `src/main.blood` — `stdio` newline-delimited transport loop and service wiring.
- `src/allabolag_tests.blood` — Offline unit tests (including `http.Client.Stub` MCP protocol tests).

## Notes

- Allabolag's public web pages embed Next.js `__NEXT_DATA__` JSON; if Allabolag changes its frontend data shape in the future, only the cursor paths in `src/allabolag.blood` need updating.
- Blood's `pkg/tls` is currently marked pre-alpha by the Blood team, which is fine for local read-only MCP tooling against public web pages.
