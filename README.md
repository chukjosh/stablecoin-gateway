# Stablecoin Integration Gateway

A working website that puts the five-layer framework from our research into practice:
**Integrating Stablecoin Payment Systems with Commercial Banking Infrastructure: A Technical and Security Perspective**
(Group 8, Group A, Department of Computer Science, Lagos State University, Ojo).

It is an **educational simulation**. The licences, wallets, sanctions list and finality times are
illustrative examples. No real money, tokens or blockchain are used.

## What it does

| Page | What you can do |
|---|---|
| **Gateway** | Click a situation card and watch an inbound remittance to a Nigerian bank as an **animation**: a token travels through six stages and the ten framework controls light up one by one (passed, failed or switched off). Completed transfers post to a bank ledger and a token ledger, and the two are reconciled. A master switch turns all controls off, and Speed and Replay controls change the playback. |
| **Contract** | Click a **Quick try** (mint with one key, above the cap, without reserves, from a frozen wallet, while paused) and read a plain-English explanation. Switch a safeguard off and click it again to see the difference. An advanced panel allows free experiments. |
| **CBN rules** | The rules of the CBN Regulations for Non-Security Virtual Assets (effective 5 November 2026) written as 21 checks ("compliance as code"). Click a case, such as an algorithmic stablecoin or a peer-to-peer trade with a name mismatch, and see which rules pass or fail, with the clause number and the possible penalty. 55 rule tests check the rules themselves. |
| **Resolv replay** | Replay the March 2026 key compromise with an animated timeline and price meter, and see which defences stop it, one at a time or together. |
| **Checklist** | Score a bank's readiness with the 21-question checklist from Appendix B of the report. |
| **Results** | Run the 16 test scenarios and the 55 CBN rule tests (the evaluation of the framework) and read or export the audit log. |
| **Guide** | Short help for every page. |

The site is designed to be simple: the home page has a **Start the demo** button, every page explains what to do, and it works on a phone (a one-row swipeable menu, two-column situation cards and a vertical animation).

The pages are plain **HTML, CSS and JavaScript**. A small Python file, `server.py`, serves the
files and can save the audit log and test results to the `data` folder.

## Quick start

You need a modern browser. `server.py` needs **Python 3.8 or newer** (no packages to install).

**Option A: with the Python server (records are also saved in the `data` folder)**

1. Open a terminal in the project folder (the folder that contains `server.py`).
2. Run:

   ```
   python server.py
   ```

   On some systems use `python3 server.py` or `py server.py`. On Windows you can double-click
   `start_windows.bat`. On macOS or Linux run `sh start_mac_linux.sh`.
3. Open <http://localhost:8000> in your browser.
4. Press `Ctrl+C` in the terminal to stop the server.

Options: `python server.py --port 9000` changes the port. `python server.py --host 0.0.0.0` lets
other devices on your network open the site (use the computer's address instead of `localhost`).

**Option B: without Python**

Open `public/index.html` in a browser. Everything works except saving to the `data` folder;
records stay in the browser only.

## Project structure

```
stablecoin-gateway/
  server.py                 Serves public/ and a small API (Python standard library only)
  start_windows.bat         Double-click launcher for Windows
  start_mac_linux.sh        Launcher for macOS and Linux
  README.md                 This file
  data/                     Created records: audit_log.json, test_results.json
  tests/run_tests.js        Runs the 16 scenarios from the command line (needs Node.js, optional)
  public/
    index.html              Home
    cbn_rules.html          CBN rules
    gateway.html            Remittance gateway
    contract.html           Contract safeguards
    resolv.html             Resolv replay
    checklist.html          Readiness checklist
    results.html            Test scenarios and audit log
    guide.html              Help
    css/styles.css          Shared styles
    img/lasu-logo.png       Logo
    js/
      registry.js           Example tokens, chains, partners, sanctioned wallets
      ledger.js             Simulated bank ledger and token ledger, reconciliation
      controls.js           The ten framework controls and the remittance process
      contract.js           Simulated stablecoin contract with safeguards
      scenarios.js          Resolv replay, defence matrix and the 16 test scenarios
      cbn_rules.js          The 21 CBN rules as checks, ready-made cases and 55 rule tests
      checklistData.js      The 21 checklist questions and the scoring
      store.js              Saves records in the browser and, if available, on the server
      ui.js                 Shared header, footer and helpers
      page_*.js             The behaviour of each page
```

## How it links to the research

| Framework layer | Controls in the software |
|---|---|
| 1 Asset | Issuer licence, approved token list, reserve attestation age; contract reserve backing check |
| 2 Ledger | Approved chain list, finality threshold, concentration limit |
| 3 Bank integration | Round-the-clock posting and reconciliation; multi-party key approval (contract) |
| 4 Security and compliance | Wallet screening, transfer limits, mint cap, pause and freeze, monitoring, depeg alert |
| 5 Governance | Partner licence check, audit log, readiness checklist |

The Resolv figures (about 80 million unbacked tokens, a price fall of about 74 percent) come from
public reports cited in the research report (Decrypt, 2026; BlockEden, 2026). The model reproduces
them for illustration.

## Running the tests

The 16 scenarios run in the browser on the **Results** page. To run them from a terminal instead
(needs Node.js):

```
node tests/run_tests.js
```

Each scenario states the expected outcome and checks it. All 16 scenarios and all 55 CBN rule tests should pass.

**Note on the CBN rules:** the clause numbers, amounts and deadlines come from a law-firm summary of the
Regulations (Legal 500, 2026). Check each one against the CBN's own text before relying on it.

## The server API (optional)

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Returns `{"status": "ok"}`; the pages use it to detect the server |
| `GET /api/audit` | Returns the saved audit log |
| `POST /api/audit` | Adds one entry to the audit log |
| `POST /api/audit/clear` | Empties the audit log |
| `GET /api/results` | Returns the last saved test results |
| `POST /api/results` | Saves the test results |

The server listens on `127.0.0.1` by default, so only your own computer can reach it. Requests larger
than 200 KB are refused, and only files inside `public/` are served.

## Troubleshooting

| Problem | What to do |
|---|---|
| `python` is not recognised | Try `python3 server.py` or `py server.py`, or install Python from python.org |
| "Address already in use" | Another program uses port 8000. Run `python server.py --port 9000` |
| The page shows "Browser-only mode" | The server is not running, or you opened the file directly. Start `server.py` and use `http://localhost:8000` |
| Old data appears | Use **Clear log** on the Results page, or delete the files in `data/` |
| Changes to the code do not appear | Refresh the browser with `Ctrl+F5` |

## Hosting as a static site

The `public` folder can be uploaded to any static host (for example GitHub Pages, Netlify or
Vercel). On Vercel: framework preset **Other**, no build command, no install command, output directory **public**. Without `server.py` the records are kept in the visitor's browser only.

## Limits

This is a simulation for study. It does not connect to a blockchain, a bank or any real service, and its
reference data are examples. A real deployment would need real integrations, independent security
review and regulatory approval.
