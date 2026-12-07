# AI data-exposure audit: Phase 1 (read-only)

## Why it is a script you run, not something the AI runs

The brief says no confidential content may go to an AI service. If an AI agent ran this audit on the
workstation, every result (including file paths, which often contain client and project names)
would go back to the model. So the audit runs **locally and offline**. Only a redacted summary,
which you review first, is ever shared.

## Run (Windows PowerShell 5.1 or 7, normal user, no admin needed)

1. Copy `Invoke-AiExposureAudit.ps1` to the workstation. Read it before running it; it is about 400 lines.
2. Optional: create a watchlist **outside** any repo or synced folder (for example on a BitLocker
   volume): one confidential term per line, such as client names, project codes and site names. This
   is how the scan tells generic BIM terms apart from real project data.
3. Close Claude Desktop, ChatGPT, VS Code and any running agents. This gives a consistent snapshot;
   files are opened read-only either way.
4. From a plain PowerShell window (not a VS Code terminal with AI extensions active):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Invoke-AiExposureAudit.ps1 `
  -ProjectRoots 'C:\path\Deliver','C:\path\SDTools','C:\path\RevitHealthChecker','C:\path\IfcTools' `
  -ClientDataRoots "$env:USERPROFILE\OneDrive - <org>","D:\Models" `
  -WatchlistPath 'D:\secure\watchlist.txt'
```

Output goes to `%USERPROFILE%\AI-Security-Audit\<timestamp>\`. The folder is limited to you, SYSTEM and Administrators.

| File | Contents | Share? |
|---|---|---|
| `summary.json` | inventory, storage stats, auth methods, MCP/permission settings, reachability, session counts, all aggregate | after your review |
| `remediation-register.csv` | draft register (deliverable B) with redacted locations | after your review |
| `audit-report.md` | draft audit report (deliverable A, Phase 1 part) | after your review |
| `RESTRICTED-do-not-share\*` | real paths, env var names, credential targets, secret fingerprints per file | **never**; keep as evidence |

## What it does

| Brief § | Coverage |
|---|---|
| 3 | Installed AI apps and versions (registry, MSIX, PATH, npm global, VS Code extensions; nothing is executed), storage roots for Claude Code/Desktop, Codex, ChatGPT, VS Code/Cursor/Windsurf global and workspace storage, MSIX packages, plus discovery by name. Reports file counts, size and last write. |
| 4 | Pattern scan of every readable file in those stores: model file references, IFC GlobalIds, Revit UniqueIds and ElementIds, coordinates/EPSG/survey points, ACC/APS URNs, Revizto, Power BI, Excel, SQL connection strings, SharePoint, UNC paths, Tailscale hosts, generic BIM terms (rated Low), watchlist terms. |
| 5 | For each project root: real data files inside the repo, location in OneDrive/SharePoint/client folders, agent instruction files, Claude deny rules, `.mcp.json`, `.gitignore` coverage, pre-commit hooks, git remote host. Reachability: mapped drives, OneDrive/SharePoint sync roots, Tailscale peers (from local `tailscale status`), SQL services, ODBC DSNs, SQL client tools, Claude Code project directories under sync or client roots. |
| 6 | Secret patterns, fingerprinted with a salted HMAC (values never written). Env vars, `.env`/appsettings/user-secrets/`.git-credentials`/`.npmrc`: names and counts only. **Live secret values are checked for verbatim reuse inside AI transcripts**, which answers "which credentials appeared in AI sessions". Credential Manager targets are classified. MCP servers are classified (database, shell, filesystem, BIM). Claude Code permission modes and Codex `approval_policy`/`sandbox_mode` are recorded. |
| 8 | Severity and evidence status are assigned per the brief. Session or transcript hits are marked *potential* external transmission, never as a confirmed breach. |

The script makes no network calls, deletes nothing, changes no settings and does not connect to SQL or Tailscale peers.

**Limitations:** Electron stores use compressed LevelDB (Claude Desktop, ChatGPT, VS Code chat), so matches inside them may be missed; the count of such files is reported. Pattern matching produces false positives and false negatives. Credential Manager secrets are never read.

## Phase 2 hand-back

Send back only `summary.json` and `remediation-register.csv`, after reading them yourself. Remove anything that still looks identifying. I will turn them into the risk assessment (Phase 2) and the remediation plan for approval (Phase 3).

## Cloud-side checks to do by hand (§7): unverifiable locally

| Service | Where to check |
|---|---|
| Claude (claude.ai / Desktop / Code) | Settings → Privacy: model-improvement setting; account plan type (consumer vs Team/Enterprise, which have different retention); Claude Code web sessions list at claude.ai/code; connected connectors (Settings → Connectors) |
| ChatGPT / Codex | Settings → Data controls: "Improve the model for everyone"; Codex cloud tasks list; connected apps; workspace type (Business/Enterprise defaults differ) |
| Formal deletion | Each provider's privacy request portal or privacy contact, for data not removable through in-app deletion |

Deleting local files does **not** remove cloud copies, and cloud deletion follows the provider's retention schedule.
