<#
.SYNOPSIS
  Phase 1 - READ-ONLY local audit of AI-tool data retention and access on a Windows workstation.

.DESCRIPTION
  * Makes no network calls and changes no settings. Deletes and modifies nothing it scans.
  * Opens scanned files read-only with share flags, so apps that are running are not blocked.
  * Writes only into its own output folder, which is locked to the current user, SYSTEM and
    local Administrators.
  * Shareable outputs (summary.json, remediation-register.csv, audit-report.md) hold only
    aggregate counts, category names and salted hash tags. They never hold file contents,
    matched text, secret values, client or project names, or real paths.
  * The RESTRICTED-do-not-share sub-folder maps tags back to real paths, so you can act on the
    findings yourself. Never give it to an AI tool, and never open it inside an AI-enabled
    editor or agent session.

.PARAMETER ProjectRoots
  Local paths of development repositories to review (Deliver, SD Tools, Revit Health Checker,
  IFC tools, Power BI / SQL / APS / ACC / Revizto integrations).
.PARAMETER ClientDataRoots
  Local paths that hold client models or documents (for example synced ACC or SharePoint
  libraries, or model folders). Used to detect whether AI sessions ran inside or referenced them.
.PARAMETER WatchlistPath
  Optional UTF-8 text file with one confidential term per line (client names, project codes,
  site names). Keep it outside any AI-accessible folder. Terms are never written out: each
  appears only as a WL-xxxxxxxx tag.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\Invoke-AiExposureAudit.ps1 `
     -ProjectRoots 'C:\dev\Deliver','C:\dev\SDTools' `
     -ClientDataRoots "$env:USERPROFILE\OneDrive - Company\Projects" `
     -WatchlistPath 'D:\secure\watchlist.txt'
#>
[CmdletBinding()]
param(
  [string]  $OutRoot = (Join-Path $env:USERPROFILE 'AI-Security-Audit'),
  [string[]]$ProjectRoots = @(),
  [string[]]$ClientDataRoots = @(),
  [string]  $WatchlistPath = '',
  [int]     $MaxFileMB = 64,
  [switch]  $SkipContentScan
)

$ErrorActionPreference = 'Continue'
$started = Get-Date

# ---------------------------------------------------------------- output folder + ACL
if (-not (Test-Path $OutRoot)) { New-Item -ItemType Directory -Path $OutRoot -Force | Out-Null }
$me = [Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls $OutRoot /inheritance:r /grant:r "${me}:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" | Out-Null
$OutDir = Join-Path $OutRoot (Get-Date -Format 'yyyyMMdd-HHmmss')
$RDir   = Join-Path $OutDir 'RESTRICTED-do-not-share'
New-Item -ItemType Directory -Path $RDir -Force | Out-Null
Set-Content -Path (Join-Path $RDir 'README.txt') -Value @'
RESTRICTED. This folder maps redacted tags to real paths, env var names and credential targets.
Do not upload it, paste it, or open it in any AI-enabled tool (VS Code with AI extensions,
Claude, ChatGPT, Codex, Copilot, Cursor...). Keep it as evidence until remediation is signed off.
'@

# Persistent salt: tags stay stable across re-runs, which Phase 6 verification relies on.
$saltFile = Join-Path $OutRoot '.salt'
if (Test-Path $saltFile) { $salt = [IO.File]::ReadAllBytes($saltFile) }
else { $salt = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($salt); [IO.File]::WriteAllBytes($saltFile, $salt) }
$hmac = New-Object Security.Cryptography.HMACSHA256 (,$salt)
function Get-Tag([string]$prefix, [string]$s) {
  $h = $hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($s.ToLowerInvariant()))
  return $prefix + '-' + (([BitConverter]::ToString($h, 0, 4)) -replace '-', '').ToLower()
}

$PathMap = @{}
$GenericSeg = '^(\.claude|\.codex|\.vscode|\.cursor|\.continue|\.aws|projects|sessions|todos|file-history|shell-snapshots|statsig|ide|plugins|logs?|log|history\.jsonl|Code|Code - Insiders|Cursor|Windsurf|User|globalStorage|workspaceStorage|chatSessions|chatEditingSessions|Claude|AnthropicClaude|ChatGPT|Codex|OpenAI|Packages|LocalCache|LocalState|Roaming|Local|Cache|Cache_Data|Code Cache|GPUCache|IndexedDB|Local Storage|leveldb|Session Storage|blob_storage|Network|Partitions|extensions|settings\.json|settings\.local\.json|config\.toml|auth\.json|\.credentials\.json|claude_desktop_config\.json|mcp\.json|state\.vscdb(\.backup)?|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[a-z]+)?|[0-9a-f]{32}|rollout-[0-9T:\-]+[0-9a-f\-]*\.jsonl|[0-9]+\.(log|ldb)|CURRENT|LOCK|LOG(\.old)?|MANIFEST-[0-9]+)$'
function Redact-Path([string]$p) {
  if (-not $p) { return '' }
  $r = $p
  foreach ($pair in @(@('%LOCALAPPDATA%', $env:LOCALAPPDATA), @('%APPDATA%', $env:APPDATA), @('%USERPROFILE%', $env:USERPROFILE))) {
    if ($pair[1] -and $r.StartsWith($pair[1], [StringComparison]::OrdinalIgnoreCase)) { $r = $pair[0] + $r.Substring($pair[1].Length); break }
  }
  $segs = $r -split '[\\/]'
  $out = foreach ($s in $segs) {
    if ($s -eq '' -or $s -match '^%[A-Z]+%$' -or $s -match '^[A-Za-z]:$' -or $s -match $GenericSeg) { $s }
    else { $ext = [IO.Path]::GetExtension($s); (Get-Tag 'S' $s) + $ext }
  }
  $red = ($out -join '\')
  $PathMap[$red] = $p
  return $red
}

# ---------------------------------------------------------------- 1. inventory
Write-Host '[1/7] Inventory of AI applications'
$AiNameRx = '(claude|anthropic|openai|chatgpt|codex|copilot|cursor|windsurf|codeium|continue|cline|roo[- ]?code|tabnine|ollama|lm ?studio|gemini|aider|amazon ?q|cody|jan\b|msty)'
$Inventory = New-Object System.Collections.ArrayList
$uninst = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
Get-ItemProperty $uninst -ErrorAction SilentlyContinue | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -match $AiNameRx } | ForEach-Object {
  [void]$Inventory.Add([pscustomobject]@{ Source = 'Installed program'; Name = $_.DisplayName; Version = $_.DisplayVersion; Location = (Redact-Path $_.InstallLocation) }) }
try { Get-AppxPackage -ErrorAction Stop | Where-Object { $_.Name -match $AiNameRx } | ForEach-Object {
  [void]$Inventory.Add([pscustomobject]@{ Source = 'Store/MSIX package'; Name = $_.Name; Version = "$($_.Version)"; Location = 'WindowsApps' }) } } catch {}
foreach ($cli in 'claude', 'codex', 'copilot', 'gemini', 'aider', 'ollama', 'cursor', 'code') {
  $c = Get-Command $cli -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { $v = ''; try { $v = (Get-Item $c.Source).VersionInfo.ProductVersion } catch {}
    [void]$Inventory.Add([pscustomobject]@{ Source = 'CLI on PATH (not executed)'; Name = $cli; Version = $v; Location = (Redact-Path $c.Source) }) }
}
foreach ($pkg in '@anthropic-ai\claude-code', '@openai\codex', '@google\gemini-cli', '@githubnext\github-copilot-cli') {
  $pj = Join-Path $env:APPDATA "npm\node_modules\$pkg\package.json"
  if (Test-Path $pj) { try { $j = Get-Content $pj -Raw | ConvertFrom-Json; [void]$Inventory.Add([pscustomobject]@{ Source = 'npm global'; Name = $pkg; Version = $j.version; Location = '%APPDATA%\npm\node_modules' }) } catch {} }
}
$extDir = Join-Path $env:USERPROFILE '.vscode\extensions'
$ExtRx = '(copilot|claude|anthropic|openai|chatgpt|codex|continue|cline|roo|codeium|windsurf|tabnine|gemini|amazon-q|aws-toolkit|mcp|cody|sourcegraph|blackbox|kilocode)'
if (Test-Path $extDir) { Get-ChildItem $extDir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $ExtRx } | ForEach-Object {
  $n = $_.Name -replace '-(\d+\.\d+\.\d+.*)$', ''; $v = if ($_.Name -match '-(\d+\.\d+\.\d+[^\\]*)$') { $Matches[1] } else { '' }
  [void]$Inventory.Add([pscustomobject]@{ Source = 'VS Code extension'; Name = $n; Version = $v; Location = '%USERPROFILE%\.vscode\extensions' }) } }

# ---------------------------------------------------------------- 2. storage roots
Write-Host '[2/7] Locating AI storage'
$H = $env:USERPROFILE; $A = $env:APPDATA; $L = $env:LOCALAPPDATA
$Roots = New-Object System.Collections.ArrayList
function Add-Root($app, $path, $kind) { if ($path -and (Test-Path -LiteralPath $path)) { [void]$Roots.Add([pscustomobject]@{ App = $app; Path = (Resolve-Path -LiteralPath $path).ProviderPath; Kind = $kind }) } }
Add-Root 'Claude Code' "$H\.claude" 'transcripts/memory/settings/file-history'
Add-Root 'Claude Code' "$H\.claude.json" 'global state + MCP config'
Add-Root 'Claude Desktop' "$A\Claude" 'desktop app data (Electron)'
Add-Root 'Claude Desktop' "$L\AnthropicClaude" 'desktop app install/cache'
Add-Root 'OpenAI Codex' "$H\.codex" 'sessions/history/config/auth'
Add-Root 'ChatGPT Desktop' "$A\ChatGPT" 'desktop app data'
Add-Root 'ChatGPT Desktop' "$L\Programs\ChatGPT" 'desktop app install'
foreach ($ed in 'Code', 'Code - Insiders', 'Cursor', 'Windsurf') {
  Add-Root "$ed (globalStorage)" "$A\$ed\User\globalStorage" 'extension global state'
  Add-Root "$ed (workspaceStorage)" "$A\$ed\User\workspaceStorage" 'per-workspace state + chat sessions'
  Add-Root "$ed (settings)" "$A\$ed\User\settings.json" 'user settings'
  Add-Root "$ed (settings)" "$A\$ed\User\mcp.json" 'MCP config'
  Add-Root "$ed (logs)" "$A\$ed\logs" 'logs'
}
Get-ChildItem "$L\Packages" -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $AiNameRx } | ForEach-Object { Add-Root ('MSIX: ' + ($_.Name -replace '_.*$', '')) $_.FullName 'packaged app data' }
$covered = @($Roots | ForEach-Object { $_.Path.ToLower() })
foreach ($base in @($H, $A, $L)) {
  Get-ChildItem $base -Directory -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $AiNameRx -and $covered -notcontains $_.FullName.ToLower() } |
    ForEach-Object { Add-Root ('Other: ' + $_.Name) $_.FullName 'discovered by name' }
}

$StorageStats = foreach ($r in $Roots) {
  $items = @(Get-ChildItem -LiteralPath $r.Path -Recurse -File -Force -ErrorAction SilentlyContinue)
  if ((Get-Item -LiteralPath $r.Path).PSIsContainer -eq $false) { $items = @(Get-Item -LiteralPath $r.Path) }
  $last = ($items | Measure-Object LastWriteTime -Maximum).Maximum
  [pscustomobject]@{ App = $r.App; Location = (Redact-Path $r.Path); Kind = $r.Kind; Files = $items.Count
    SizeMB = [math]::Round((($items | Measure-Object Length -Sum).Sum / 1MB), 1); LastWrite = if ($last) { $last.ToString('yyyy-MM-dd') } else { '' } }
}

# ---------------------------------------------------------------- 3. auth + agent config (never outputs values)
Write-Host '[3/7] Authentication, MCP and permission configuration'
function Get-AclFlag($p) { try { $bad = (Get-Acl -LiteralPath $p).Access | Where-Object { $_.IdentityReference -notmatch "(^|\\)($([regex]::Escape($env:USERNAME))|SYSTEM|Administrators)$" -and $_.AccessControlType -eq 'Allow' }
    if ($bad) { 'readable by other principals' } else { 'owner/SYSTEM/Admins only' } } catch { 'unknown' } }
function Read-JsonSafe($p) { try { return (Get-Content -LiteralPath $p -Raw -ErrorAction Stop | ConvertFrom-Json) } catch { return $null } }
$Auth = New-Object System.Collections.ArrayList
$cc = "$H\.claude\.credentials.json"
if (Test-Path $cc) { [void]$Auth.Add([pscustomobject]@{ App = 'Claude Code'; Method = 'OAuth token file (plaintext JSON on disk)'; Location = (Redact-Path $cc); FileAcl = (Get-AclFlag $cc) }) }
$cj = Read-JsonSafe "$H\.claude.json"
if ($cj -and $cj.PSObject.Properties['oauthAccount']) { [void]$Auth.Add([pscustomobject]@{ App = 'Claude Code'; Method = 'Claude account login (oauthAccount present)'; Location = '%USERPROFILE%\.claude.json'; FileAcl = (Get-AclFlag "$H\.claude.json") }) }
$ca = Read-JsonSafe "$H\.codex\auth.json"
if ($ca) { $m = @(); if ($ca.PSObject.Properties['OPENAI_API_KEY'] -and $ca.OPENAI_API_KEY) { $m += 'API key' }; if ($ca.PSObject.Properties['tokens'] -and $ca.tokens) { $m += 'ChatGPT account login' }
  [void]$Auth.Add([pscustomobject]@{ App = 'OpenAI Codex'; Method = ($m -join ' + '); Location = '%USERPROFILE%\.codex\auth.json'; FileAcl = (Get-AclFlag "$H\.codex\auth.json") }) }
foreach ($v in 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN', 'GEMINI_API_KEY') {
  foreach ($scope in 'User', 'Machine') { if ([Environment]::GetEnvironmentVariable($v, $scope)) { [void]$Auth.Add([pscustomobject]@{ App = 'Environment'; Method = "$v set ($scope scope)"; Location = "Environment:$scope"; FileAcl = 'n/a' }) } } }

# MCP servers + permissions
$McpServers = New-Object System.Collections.ArrayList
function Add-Mcp($app, $src, $name, $def) {
  $cmd = ''; $argv = @(); $envNames = @()
  if ($def.PSObject.Properties['command']) { $cmd = [string]$def.command }
  if ($def.PSObject.Properties['args']) { $argv = @($def.args) }
  if ($def.PSObject.Properties['env'] -and $def.env) { $envNames = @($def.env.PSObject.Properties.Name) }
  $url = if ($def.PSObject.Properties['url']) { 'remote' } else { 'local' }
  $blob = ($name + ' ' + $cmd + ' ' + ($argv -join ' ')).ToLower()
  $class = if ($blob -match 'sql|postgres|mysql|mssql|database|db') { 'database' } elseif ($blob -match 'filesystem|file') { 'filesystem' } elseif ($blob -match 'shell|terminal|exec|powershell|cmd') { 'shell' } elseif ($blob -match 'github|git') { 'git/github' } elseif ($blob -match 'browser|playwright|puppeteer|fetch|web') { 'web/browser' } elseif ($blob -match 'autodesk|aps|acc|forge|revit|ifc|revizto|bim') { 'BIM/ACC' } else { 'other' }
  [void]$McpServers.Add([pscustomobject]@{ App = $app; Source = (Redact-Path $src); ServerTag = (Get-Tag 'MCP' $name); ServerName = $name; Class = $class; Transport = $url
    Launcher = ([IO.Path]::GetFileNameWithoutExtension($cmd)); AbsPathArgs = @($argv | Where-Object { "$_" -match '^[A-Za-z]:\\|^\\\\' }).Count
    SecretLikeEnvVars = @($envNames | Where-Object { $_ -match 'key|token|secret|pass|conn|pwd' }).Count })
}
$cdc = Read-JsonSafe "$A\Claude\claude_desktop_config.json"
if ($cdc -and $cdc.PSObject.Properties['mcpServers']) { foreach ($p in $cdc.mcpServers.PSObject.Properties) { Add-Mcp 'Claude Desktop' "$A\Claude\claude_desktop_config.json" $p.Name $p.Value } }
if ($cj) {
  if ($cj.PSObject.Properties['mcpServers']) { foreach ($p in $cj.mcpServers.PSObject.Properties) { Add-Mcp 'Claude Code (user)' "$H\.claude.json" $p.Name $p.Value } }
  if ($cj.PSObject.Properties['projects']) { foreach ($pr in $cj.projects.PSObject.Properties) { if ($pr.Value.PSObject.Properties['mcpServers']) { foreach ($p in $pr.Value.mcpServers.PSObject.Properties) { Add-Mcp 'Claude Code (project)' $pr.Name $p.Name $p.Value } } } }
}
foreach ($ed in 'Code', 'Code - Insiders', 'Cursor') { $mj = Read-JsonSafe "$A\$ed\User\mcp.json"; if ($mj -and $mj.PSObject.Properties['servers']) { foreach ($p in $mj.servers.PSObject.Properties) { Add-Mcp $ed "$A\$ed\User\mcp.json" $p.Name $p.Value } } }
$codexCfg = "$H\.codex\config.toml"; $CodexPolicy = @{}
if (Test-Path $codexCfg) {
  $t = Get-Content $codexCfg -Raw
  foreach ($k in 'approval_policy', 'sandbox_mode', 'network_access', 'model_provider') { if ($t -match "(?m)^\s*$k\s*=\s*""?([^""\r\n]+)") { $CodexPolicy[$k] = $Matches[1].Trim() } }
  foreach ($mm in [regex]::Matches($t, '(?m)^\[mcp_servers\.([^\]]+)\]')) { Add-Mcp 'OpenAI Codex' $codexCfg $mm.Groups[1].Value ([pscustomobject]@{}) }
}
$ClaudePerms = @{}
foreach ($sf in "$H\.claude\settings.json", "$H\.claude\settings.local.json", "$env:ProgramData\ClaudeCode\managed-settings.json", "$env:ProgramFiles\ClaudeCode\managed-settings.json") {
  $s = Read-JsonSafe $sf; if (-not $s) { continue }
  $o = @{ allow = 0; deny = 0; ask = 0; defaultMode = ''; bypassAllowed = $true; sandbox = $false }
  if ($s.PSObject.Properties['permissions']) { $pp = $s.permissions
    foreach ($k in 'allow', 'deny', 'ask') { if ($pp.PSObject.Properties[$k]) { $o[$k] = @($pp.$k).Count } }
    if ($pp.PSObject.Properties['defaultMode']) { $o.defaultMode = [string]$pp.defaultMode }
    if ($pp.PSObject.Properties['disableBypassPermissionsMode']) { $o.bypassAllowed = $false } }
  if ($s.PSObject.Properties['sandbox']) { $o.sandbox = $true }
  $ClaudePerms[(Redact-Path $sf)] = $o
}

# ---------------------------------------------------------------- 4. credentials inventory (names/counts only)
Write-Host '[4/7] Credentials inventory (values are never written out)'
$SecretNameRx = '(key|token|secret|passw|pwd|conn(ection)?str|credential|client_id|clientid|sas|bearer|private)'
$KnownSecrets = New-Object System.Collections.ArrayList   # held in memory only
$EnvSecretNames = New-Object System.Collections.ArrayList
foreach ($scope in 'User', 'Machine') {
  $vars = [Environment]::GetEnvironmentVariables($scope)
  foreach ($k in $vars.Keys) { if ($k -match $SecretNameRx) { $val = [string]$vars[$k]; $id = Get-Tag 'ENV' "$scope/$k"
      [void]$EnvSecretNames.Add([pscustomobject]@{ Id = $id; Scope = $scope; Name = $k; ValueLength = $val.Length })
      if ($val.Length -ge 12 -and $val -notmatch '^[A-Za-z]:\\|^%') { [void]$KnownSecrets.Add(@{ Id = $id; Value = $val; Origin = "env:$scope" }) } } } }
$CredTargets = New-Object System.Collections.ArrayList
try { (& cmdkey /list) | ForEach-Object { if ($_ -match '^\s*Target:\s*(.+)$') { $tg = $Matches[1].Trim()
      $cls = if ($tg -match 'git:|github') { 'GitHub/git' } elseif ($tg -match 'autodesk|adsk') { 'Autodesk' } elseif ($tg -match 'revizto') { 'Revizto' } elseif ($tg -match 'MicrosoftAccount|microsoftoffice|OneDrive|SharePoint|AzureAD|aad') { 'Microsoft 365/Entra' } elseif ($tg -match 'Domain:|TERMSRV') { 'Windows/RDP domain' } elseif ($tg -match 'sql') { 'SQL' } elseif ($tg -match 'cloudflare') { 'Cloudflare' } elseif ($tg -match 'google') { 'Google' } elseif ($tg -match 'claude|anthropic|openai|codex|copilot') { 'AI tool' } else { 'Other' }
      [void]$CredTargets.Add([pscustomobject]@{ Id = (Get-Tag 'CM' $tg); Class = $cls; Target = $tg }) } } } catch {}

$EnvFiles = New-Object System.Collections.ArrayList
$SkipDirRx = '\\(node_modules|\.git|bin|obj|packages|\.venv|venv|__pycache__|dist|build)(\\|$)'
function Collect-SecretFile($f, $proj) {
  $red = Redact-Path $f.FullName; $n = 0
  try { foreach ($line in [IO.File]::ReadAllLines($f.FullName)) {
      if ($line -match '^\s*(export\s+)?([A-Za-z_][A-Za-z0-9_.:]*)\s*[=:]\s*"?([^"#\r\n]+)"?' -and $Matches[2] -match $SecretNameRx) { $val = $Matches[3].Trim().Trim('"', "'", ',')
        if ($val.Length -ge 12) { $n++; [void]$KnownSecrets.Add(@{ Id = (Get-Tag 'FILE' ($f.FullName + '|' + $Matches[2])); Value = $val; Origin = "file:$red" }) } }
      foreach ($cm in [regex]::Matches($line, '(?i)(?:password|pwd)\s*=\s*([^;"''\s]{6,})')) { $n++; [void]$KnownSecrets.Add(@{ Id = (Get-Tag 'FILE' ($f.FullName + '|' + $cm.Value)); Value = $cm.Groups[1].Value; Origin = "file:$red" }) } } } catch {}
  $tracked = 'unknown'
  if ($proj) { try { Push-Location $proj; $rel = Resolve-Path -Relative $f.FullName; $g = & git ls-files -- $rel 2>$null; $tracked = if ($g) { 'TRACKED IN GIT' } else { 'untracked' }; Pop-Location } catch { Pop-Location } }
  [void]$EnvFiles.Add([pscustomobject]@{ Project = if ($proj) { Get-Tag 'P' $proj } else { '' }; Location = $red; SecretLikeEntries = $n; Git = $tracked; Acl = (Get-AclFlag $f.FullName) })
}
$secretFileRx = '^(\.env(\..+)?|appsettings(\..+)?\.json|secrets\.json|local\.settings\.json|web\.config|app\.config|.*\.publishsettings|credentials(\.json)?|client_secret.*\.json|\.npmrc|\.pypirc|\.netrc|\.git-credentials|wrangler\.toml|\.dev\.vars)$'
Get-ChildItem "$A\Microsoft\UserSecrets" -Recurse -File -Filter secrets.json -ErrorAction SilentlyContinue | ForEach-Object { Collect-SecretFile $_ $null }
foreach ($f in '.git-credentials', '.npmrc', '.netrc', '.pypirc') { if (Test-Path "$H\$f") { Collect-SecretFile (Get-Item "$H\$f" -Force) $null } }

# ---------------------------------------------------------------- 5. development projects
Write-Host '[5/7] Development project boundaries'
$Projects = foreach ($pr in $ProjectRoots) {
  if (-not (Test-Path $pr)) { continue }
  $pr = (Resolve-Path $pr).ProviderPath
  $files = @(Get-ChildItem $pr -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $SkipDirRx })
  $files | Where-Object { $_.Name -match $secretFileRx } | ForEach-Object { Collect-SecretFile $_ $pr }
  $bim = @($files | Where-Object { $_.Extension -match '^\.(rvt|rfa|rte|ifc|ifczip|ifcxml|nwc|nwd|nwf|dwg|pbix|xlsx|xlsm|bak|mdf|ldf|bacpac|sqlite|db)$' })
  $deny = 0; $ps = Read-JsonSafe (Join-Path $pr '.claude\settings.json'); if ($ps -and $ps.PSObject.Properties['permissions'] -and $ps.permissions.PSObject.Properties['deny']) { $deny = @($ps.permissions.deny).Count }
  $gi = Join-Path $pr '.gitignore'; $giEnv = (Test-Path $gi) -and ((Get-Content $gi -Raw) -match '(?m)^\s*\*?\.env')
  $hook = (Test-Path (Join-Path $pr '.pre-commit-config.yaml')) -or (Test-Path (Join-Path $pr '.git\hooks\pre-commit')) -or (Test-Path (Join-Path $pr '.husky'))
  $remote = ''; try { Push-Location $pr; $remote = (& git remote -v 2>$null | Select-Object -First 1) -replace '\s.*$', ''; Pop-Location } catch { Pop-Location }
  $inClient = [bool]($ClientDataRoots | Where-Object { $_ -and $pr.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) })
  [pscustomobject]@{ Project = (Get-Tag 'P' $pr); Location = (Redact-Path $pr); Files = $files.Count; DataFilesInRepo = $bim.Count
    DataFileTypes = (($bim | Group-Object { $_.Extension.ToLower() } | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ' ')
    InsideOneDriveOrSharePoint = ($pr -match 'OneDrive|SharePoint'); InsideClientDataRoot = $inClient; OnNetworkPath = ($pr -match '^\\\\')
    AgentInstructions = ((@('CLAUDE.md', 'AGENTS.md', '.github\copilot-instructions.md') | Where-Object { Test-Path (Join-Path $pr $_) }) -join ',')
    ClaudeDenyRules = $deny; ProjectMcpJson = (Test-Path (Join-Path $pr '.mcp.json')); GitignoreCoversEnv = $giEnv; PreCommitHook = $hook
    GitRemoteHost = if ($remote -match '(github\.com|dev\.azure\.com|gitlab\.com|bitbucket\.org)') { $Matches[1] } elseif ($remote) { 'other/self-hosted' } else { 'none' } }
}

# ---------------------------------------------------------------- 6. reachability (read-only, no connections to remote hosts)
Write-Host '[6/7] What an agent running as this user can reach'
$Reach = [ordered]@{}
$Reach.MappedNetworkDrives = @(Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | Where-Object { $_.DisplayRoot -like '\\*' }).Count
try { $Reach.SmbMappings = @(Get-SmbMapping -ErrorAction Stop).Count } catch { $Reach.SmbMappings = 'unable to verify' }
$sync = @(); try { $sync = @(Get-ChildItem 'HKCU:\Software\SyncEngines\Providers\OneDrive' -ErrorAction Stop | ForEach-Object { (Get-ItemProperty $_.PSPath).MountPoint } | Where-Object { $_ }) } catch {}
$Reach.OneDriveSharePointSyncRoots = $sync.Count
$Reach.OneDriveEnvRoots = @('OneDrive', 'OneDriveCommercial', 'OneDriveConsumer' | Where-Object { [Environment]::GetEnvironmentVariable($_) }).Count
$Reach.ClientDataRootsReadableByUser = @($ClientDataRoots | Where-Object { Test-Path $_ }).Count
$ts = Get-Command tailscale -ErrorAction SilentlyContinue; if (-not $ts -and (Test-Path "$env:ProgramFiles\Tailscale\tailscale.exe")) { $ts = Get-Item "$env:ProgramFiles\Tailscale\tailscale.exe" }
if ($ts) { try { $tj = (& $(if ($ts.Source) { $ts.Source } else { $ts.FullName }) status --json 2>$null) | Out-String | ConvertFrom-Json
    $peers = @($tj.Peer.PSObject.Properties.Value); $Reach.TailscalePeers = $peers.Count; $Reach.TailscalePeersOnline = @($peers | Where-Object { $_.Online }).Count
    $Reach.TailscaleSSHAvailable = @($peers | Where-Object { $_.PSObject.Properties['sshHostKeys'] -and $_.sshHostKeys }).Count } catch { $Reach.TailscalePeers = 'unable to verify' } } else { $Reach.TailscalePeers = 'not installed' }
$Reach.LocalSqlServices = @(Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^(MSSQL|MSSQLSERVER|SQLBrowser|SQLAgent|MSSQL\$)' } | ForEach-Object { "$($_.Name -replace '\$.*', '$<instance>')=$($_.Status)" })
try { $Reach.OdbcDsns = @(Get-OdbcDsn -ErrorAction Stop).Count } catch { $Reach.OdbcDsns = 'unable to verify' }
$Reach.SqlClientToolsOnPath = @('sqlcmd', 'bcp', 'Invoke-Sqlcmd', 'azuredatastudio', 'ssms' | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue })
$Reach.WSLInstalled = [bool](Get-Command wsl -ErrorAction SilentlyContinue)
$Reach.AgentsRunAsInteractiveUser = 'Yes (default for all inspected tools) - they inherit every file, share, token and network route this user has.'
$Reach.ClaudeCodeProjectDirs = 0; $Reach.ClaudeCodeProjectDirsUnderSync = 0; $Reach.ClaudeCodeProjectDirsUnderClientRoots = 0
if (Test-Path "$H\.claude\projects") { $pd = @(Get-ChildItem "$H\.claude\projects" -Directory -ErrorAction SilentlyContinue); $Reach.ClaudeCodeProjectDirs = $pd.Count
  $Reach.ClaudeCodeProjectDirsUnderSync = @($pd | Where-Object { $_.Name -match 'OneDrive|SharePoint' }).Count
  $enc = @($ClientDataRoots | ForEach-Object { ($_ -replace '[^A-Za-z0-9]', '-') }); $Reach.ClaudeCodeProjectDirsUnderClientRoots = @($pd | Where-Object { $n = $_.Name; @($enc | Where-Object { $_ -and $n.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) }).Count -gt 0 }).Count }

# ---------------------------------------------------------------- 7. content scan
$Patterns = [ordered]@{
  # --- confidential project data (High unless noted)
  'BIM model file reference (.rvt/.rfa/.ifc/.nwc/.nwd/.dwg)' = @('\b[\w\-. ]{2,}\.(rvt|rfa|rte|ifc|ifczip|ifcxml|nwc|nwd|nwf|dwg)\b', 'High')
  'IFC GlobalId values'                    = @('(GlobalId|IfcGUID|IFC ?GUID)[\s"'':=,]{1,6}[0-9A-Za-z_$]{22}\b', 'High')
  'Revit UniqueId values'                  = @('\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[0-9a-f]{8}\b', 'High')
  'Revit ElementId values'                 = @('\bElement ?Id[\s"'':=,(]{1,6}\d{4,}', 'Medium')
  'Coordinates / survey / geolocation'     = @('(-?\b\d{1,3}\.\d{5,}\s*,\s*-?\d{1,3}\.\d{5,}\b|Survey ?Point|Project ?Base ?Point|Shared ?Coordinates|EPSG:\d{4,5}|\bMGA ?(Zone ?)?\d{2}\b|\bGDA ?(94|2020)\b)', 'High')
  'ACC/APS identifiers (urn:adsk, hub/project ids)' = @('(urn:adsk\.[a-z]+:[\w.:\-]+|\bb\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|acc\.autodesk\.com/[^\s"'']+|docs\.b360\.autodesk\.com)', 'High')
  'Revizto references'                     = @('revizto', 'Medium')
  'Power BI workspace/report references'   = @('(app\.powerbi\.com/groups/[0-9a-f\-]{36}|\.pbix\b|\.pbit\b)', 'Medium')
  'Excel workbook references'              = @('\b[\w\-. ]{2,}\.(xlsx|xlsm|xlsb)\b', 'Medium')
  'SQL connection details'                 = @('((Server|Data Source)\s*=\s*[^;"''\r\n]{2,};|Initial Catalog\s*=|mssql://|sqlserver://|jdbc:sqlserver)', 'Medium')
  'SharePoint / OneDrive business paths'   = @('([a-z0-9\-]+\.sharepoint\.com|OneDrive - [A-Za-z])', 'Medium')
  'UNC network paths'                      = @('\\\\[A-Za-z0-9._\-]{2,}\\[A-Za-z0-9$._\-]{2,}', 'Medium')
  'Tailscale hosts / CGNAT addresses'      = @('(\b[\w\-]+\.[\w\-]+\.ts\.net\b|\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b)', 'Medium')
  # --- generic terminology: Low on its own, context for the categories above
  'BIM terminology (generic)'              = @('\b(BIM Execution Plan|BIM Management Plan|BEP|EIR|AIR|PIR|OIR|MIDP|TIDP|Asset Information Requirements?|Exchange Information Requirements?|asset register|model health|COBie)\b', 'Low')
  # --- credentials (Critical) - fingerprinted, never written out
  'SECRET: GitHub token'                   = @('\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})', 'Critical')
  'SECRET: Anthropic key'                  = @('\bsk-ant-[A-Za-z0-9_\-]{20,}', 'Critical')
  'SECRET: OpenAI key'                     = @('\bsk-(?!ant-)(proj-|svcacct-)?[A-Za-z0-9_\-]{20,}', 'Critical')
  'SECRET: Google API/OAuth'               = @('(AIza[0-9A-Za-z_\-]{35}|GOCSPX-[A-Za-z0-9_\-]{20,}|ya29\.[0-9A-Za-z_\-]{20,}|1//0[0-9A-Za-z_\-]{30,})', 'Critical')
  'SECRET: AWS access key'                 = @('\b(AKIA|ASIA)[0-9A-Z]{16}\b', 'Critical')
  'SECRET: Cloudflare token'               = @('(CF|CLOUDFLARE)_[A-Z_]*(TOKEN|KEY)["'']?\s*[=:]\s*["'']?[A-Za-z0-9_\-]{30,}', 'Critical')
  'SECRET: Autodesk APS client secret/id'  = @('(APS|FORGE|AUTODESK|ADSK)_?CLIENT_?(SECRET|ID)["'']?\s*[=:]\s*["'']?[A-Za-z0-9]{16,}', 'Critical')
  'SECRET: SQL / connection-string password' = @('(Password|Pwd)\s*=\s*[^;"''\s]{4,}', 'Critical')
  'SECRET: Private key block'              = @('-----BEGIN [A-Z ]*PRIVATE KEY-----', 'Critical')
  'SECRET: JWT / bearer token'             = @('(eyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}|Bearer\s+[A-Za-z0-9_\-.=]{30,})', 'Critical')
  'SECRET: Generic key=value'              = @('(api[_\-]?key|secret|access[_\-]?token|auth[_\-]?token|password)["'']?\s*[:=]\s*["''][A-Za-z0-9_\-./+=]{16,}["'']', 'Critical')
}
$Opt = [Text.RegularExpressions.RegexOptions]'IgnoreCase, CultureInvariant'
$Rx = [ordered]@{}; foreach ($k in $Patterns.Keys) { $Rx[$k] = [regex]::new($Patterns[$k][0], $Opt) }
$Watch = @()
if ($WatchlistPath -and (Test-Path $WatchlistPath)) {
  $Watch = @(Get-Content $WatchlistPath -Encoding UTF8 | Where-Object { $_.Trim().Length -ge 3 } | ForEach-Object { $t = $_.Trim(); @{ Id = (Get-Tag 'WL' $t); Rx = [regex]::new('(?<![A-Za-z0-9])' + [regex]::Escape($t) + '(?![A-Za-z0-9])', $Opt) } })
}
$BinSkip = '^\.(exe|dll|node|pak|bin|png|jpe?g|gif|webp|ico|icns|woff2?|ttf|otf|mp[34]|wav|zip|7z|gz|asar|wasm|so|dylib|pdb|cat|msi|msix|blob)$'
$CompressedHint = '^\.(ldb|sst|snappy)$'

$Agg = @{}; $SecretFP = @{}; $KnownHit = @{}; $WlHit = @{}; $Detail = New-Object System.Collections.ArrayList
$SessionStats = @{}; $Unreadable = 0; $Oversize = 0; $CompressedFiles = 0
function Test-IsSession($app, $p) {
  return ($p -match '\\\.claude\\projects\\.+\.jsonl$' -or $p -match '\\\.claude\\history\.jsonl$' -or $p -match '\\\.codex\\(sessions|archived_sessions)\\.+\.jsonl$' -or $p -match '\\\.codex\\history\.jsonl$' -or
          $p -match '\\workspaceStorage\\[^\\]+\\chat(Editing)?Sessions\\' -or $p -match '\\globalStorage\\[^\\]*(claude|anthropic|openai|chatgpt|codex|copilot|continue|cline|roo|kilocode)[^\\]*\\.*(task|session|conversation|history|chat)')
}
function Read-Shared([string]$path) {
  $fs = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite, Delete')
  try { $len = [int]$fs.Length; $buf = New-Object byte[] $len; $read = 0
    while ($read -lt $len) { $n = $fs.Read($buf, $read, $len - $read); if ($n -le 0) { break }; $read += $n }
    if ($read -ge 2 -and $buf[0] -eq 0xFF -and $buf[1] -eq 0xFE) { return [Text.Encoding]::Unicode.GetString($buf, 2, $read - 2) }
    return [Text.Encoding]::GetEncoding(28591).GetString($buf, 0, $read) } finally { $fs.Dispose() }
}

if (-not $SkipContentScan) {
  Write-Host '[7/7] Scanning AI storage locally (this can take a while)'
  $i = 0
  foreach ($r in $Roots) {
    $files = if ((Get-Item -LiteralPath $r.Path).PSIsContainer) { @(Get-ChildItem -LiteralPath $r.Path -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\(node_modules|extensions|app-[\d.]+|resources)\\' }) } else { @(Get-Item -LiteralPath $r.Path) }
    $rootRed = Redact-Path $r.Path
    foreach ($f in $files) {
      $i++; if ($i % 500 -eq 0) { Write-Host "   ...$i files" }
      if ($f.Extension -match $BinSkip) { continue }
      if ($f.Length -gt ($MaxFileMB * 1MB)) { $Oversize++; continue }
      if ($f.Extension -match $CompressedHint) { $CompressedFiles++ }
      try { $text = Read-Shared $f.FullName } catch { $Unreadable++; continue }
      $isSess = Test-IsSession $r.App $f.FullName
      $sk = "$($r.App)"; if (-not $SessionStats.ContainsKey($sk)) { $SessionStats[$sk] = @{ Sessions = 0; SessionsWithConfidential = 0; SessionsWithSecrets = 0 } }
      if ($isSess) { $SessionStats[$sk].Sessions++ }
      $fileConf = $false; $fileSec = $false
      foreach ($k in $Rx.Keys) {
        $ms = $Rx[$k].Matches($text); if ($ms.Count -eq 0) { continue }
        $sev = $Patterns[$k][1]; $ak = "$($r.App)|$rootRed|$k"
        if (-not $Agg.ContainsKey($ak)) { $Agg[$ak] = @{ App = $r.App; Root = $rootRed; Category = $k; Severity = $sev; Files = 0; Hits = 0; SessionFiles = 0 } }
        $Agg[$ak].Files++; $Agg[$ak].Hits += $ms.Count; if ($isSess) { $Agg[$ak].SessionFiles++ }
        if ($sev -eq 'Critical') { $fileSec = $true
          foreach ($m in $ms) { $fp = Get-Tag 'FP' $m.Value; if (-not $SecretFP.ContainsKey($fp)) { $SecretFP[$fp] = @{ Type = $k; Files = @{}; Apps = @{} } }; $SecretFP[$fp].Files[$f.FullName] = 1; $SecretFP[$fp].Apps[$r.App] = 1 } }
        elseif ($sev -ne 'Low') { $fileConf = $true }
        [void]$Detail.Add([pscustomobject]@{ App = $r.App; Category = $k; Severity = $sev; Hits = $ms.Count; Session = $isSess; Redacted = (Redact-Path $f.FullName); RealPath = $f.FullName; LastWrite = $f.LastWriteTime.ToString('s') })
      }
      foreach ($ks in $KnownSecrets) { if ($text.IndexOf($ks.Value, [StringComparison]::Ordinal) -ge 0) { $fileSec = $true
          if (-not $KnownHit.ContainsKey($ks.Id)) { $KnownHit[$ks.Id] = @{ Origin = $ks.Origin; Files = @{}; Apps = @{} } }; $KnownHit[$ks.Id].Files[$f.FullName] = 1; $KnownHit[$ks.Id].Apps[$r.App] = 1
          [void]$Detail.Add([pscustomobject]@{ App = $r.App; Category = "KNOWN SECRET $($ks.Id)"; Severity = 'Critical'; Hits = 1; Session = $isSess; Redacted = (Redact-Path $f.FullName); RealPath = $f.FullName; LastWrite = $f.LastWriteTime.ToString('s') }) } }
      foreach ($w in $Watch) { $c = $w.Rx.Matches($text).Count; if ($c -gt 0) { $fileConf = $true
          if (-not $WlHit.ContainsKey($w.Id)) { $WlHit[$w.Id] = @{ Files = 0; Hits = 0; Sessions = 0; Apps = @{} } }; $WlHit[$w.Id].Files++; $WlHit[$w.Id].Hits += $c; if ($isSess) { $WlHit[$w.Id].Sessions++ }; $WlHit[$w.Id].Apps[$r.App] = 1
          [void]$Detail.Add([pscustomobject]@{ App = $r.App; Category = "WATCHLIST $($w.Id)"; Severity = 'High'; Hits = $c; Session = $isSess; Redacted = (Redact-Path $f.FullName); RealPath = $f.FullName; LastWrite = $f.LastWriteTime.ToString('s') }) } }
      if ($isSess -and $fileConf) { $SessionStats[$sk].SessionsWithConfidential++ }
      if ($isSess -and $fileSec) { $SessionStats[$sk].SessionsWithSecrets++ }
      $text = $null
    }
  }
} else { Write-Host '[7/7] Content scan skipped' }

# ---------------------------------------------------------------- findings register
$Register = New-Object System.Collections.ArrayList; $fid = 0
function Add-Finding($app, $loc, $cat, $sev, $ev, $act, $files, $hits) {
  $script:fid++; [void]$Register.Add([pscustomobject]@{ FindingID = ('F-{0:D3}' -f $script:fid); Application = $app; RedactedLocation = $loc; InformationCategory = $cat; Severity = $sev; EvidenceStatus = $ev
      Files = $files; Hits = $hits; RecommendedAction = $act; ApprovalStatus = 'Pending'; RemediationStatus = 'Not started'; VerificationStatus = 'Not verified' }) }
$evTx = 'Confirmed local retention; Potential external transmission (transcript/session content is normally sent to the model provider)'
$evStore = 'Confirmed local retention; Unable to verify transmission'
foreach ($a in ($Agg.Values | Sort-Object { @{Critical = 0; High = 1; Medium = 2; Low = 3}[$_.Severity] }, App)) {
  $ev = if ($a.SessionFiles -gt 0) { $evTx } else { $evStore }
  $act = switch ($a.Severity) { 'Critical' { 'Identify credential via RESTRICTED map; rotate at issuer; then delete affected local session records (after approval) and request cloud-side deletion' }
    'High' { 'Review affected sessions locally; export evidence if policy requires; delete affected local records and matching cloud conversations (after approval)' }
    'Medium' { 'Review; delete if not needed; add path/host deny rules for agents' } default { 'No action unless combined with project identifiers' } }
  Add-Finding $a.App $a.Root $a.Category $a.Severity $ev $act $a.Files $a.Hits
}
foreach ($k in $KnownHit.Keys) { $h = $KnownHit[$k]; Add-Finding (($h.Apps.Keys) -join '; ') 'multiple (see RESTRICTED detail)' "Live credential value $k (from $(if ($h.Origin -like 'env:*') { $h.Origin } else { 'secret file' })) present in AI storage" 'Critical' $evTx 'Rotate this credential at its issuer (coordinate with production owners); then purge affected records' $h.Files.Count $h.Files.Count }
foreach ($k in $WlHit.Keys) { $w = $WlHit[$k]; Add-Finding (($w.Apps.Keys) -join '; ') 'multiple (see RESTRICTED detail)' "Confidential watchlist term $k" 'High' $(if ($w.Sessions) { $evTx } else { $evStore }) 'Review affected sessions; delete local and cloud copies after approval' $w.Files $w.Hits }
foreach ($x in $Auth) { if ($x.FileAcl -eq 'readable by other principals') { Add-Finding $x.App $x.Location 'AI tool credential file with broad ACL' 'Critical' 'Currently accessible but no confirmed transmission' 'Restrict ACL to owner; sign out/in to reissue token' 1 0 } }
foreach ($m in $McpServers) { if ($m.Class -in 'database', 'shell', 'filesystem', 'BIM/ACC') { Add-Finding $m.App $m.Source "MCP server $($m.ServerTag) class=$($m.Class) secretEnv=$($m.SecretLikeEnvVars) absPaths=$($m.AbsPathArgs)" $(if ($m.Class -eq 'database' -or $m.SecretLikeEnvVars -gt 0) { 'High' } else { 'Medium' }) 'Currently accessible but no confirmed transmission' 'Confirm need; restrict to dev/synthetic data and read-only service account; move secrets to a vault' 1 0 } }
foreach ($e in $EnvFiles) { if ($e.Git -eq 'TRACKED IN GIT') { Add-Finding 'Repository' $e.Location 'Secret file tracked in git' 'Critical' 'Currently accessible but no confirmed transmission' 'Remove from repo and history (approval required); rotate contained secrets' 1 $e.SecretLikeEntries } }
foreach ($p in $Projects) {
  if ($p.DataFilesInRepo -gt 0) { Add-Finding 'Repository' $p.Location "Data/model files inside AI-accessible repo ($($p.DataFileTypes))" 'High' 'Currently accessible but no confirmed transmission' 'Move real data out of repo; replace with synthetic fixtures' $p.DataFilesInRepo 0 }
  if ($p.InsideOneDriveOrSharePoint -or $p.InsideClientDataRoot -or $p.OnNetworkPath) { Add-Finding 'Repository' $p.Location 'Repo located in synced/client/network storage' 'Medium' 'Currently accessible but no confirmed transmission' 'Relocate dev clone to a non-synced local dev volume' 1 0 }
  if ($p.ClaudeDenyRules -eq 0) { Add-Finding 'Repository' $p.Location 'No agent deny rules for this project' 'Informational' 'Currently accessible but no confirmed transmission' 'Add managed/project deny rules (Phase 5)' 1 0 }
  if (-not $p.PreCommitHook) { Add-Finding 'Repository' $p.Location 'No pre-commit secret scanning' 'Informational' 'Currently accessible but no confirmed transmission' 'Add gitleaks pre-commit hook (Phase 5)' 1 0 }
}
if ($Reach.MappedNetworkDrives -gt 0 -or $Reach.OneDriveSharePointSyncRoots -gt 0) { Add-Finding 'All agents' 'Network drives / sync roots' "Agents can read $($Reach.MappedNetworkDrives) mapped drive(s) and $($Reach.OneDriveSharePointSyncRoots) OneDrive/SharePoint sync root(s)" 'Medium' 'Currently accessible but no confirmed transmission' 'Run agents in a separate low-privilege account or VM/Dev Box without these mappings' 1 0 }
if ($Reach.TailscalePeers -is [int] -and $Reach.TailscalePeers -gt 0) { Add-Finding 'All agents' 'Tailscale' "Tailnet reachable: $($Reach.TailscalePeers) peers ($($Reach.TailscalePeersOnline) online)" 'Medium' 'Currently accessible but no confirmed transmission' 'Tailscale ACL: deny dev/agent identity to production hosts' 1 0 }
if ($Reach.LocalSqlServices.Count -gt 0 -or ($Reach.OdbcDsns -is [int] -and $Reach.OdbcDsns -gt 0)) { Add-Finding 'All agents' 'SQL Server' "SQL services: $($Reach.LocalSqlServices -join ', '); ODBC DSNs: $($Reach.OdbcDsns); client tools: $($Reach.SqlClientToolsOnPath -join ',')" 'High' 'Currently accessible but no confirmed transmission' 'Verify whether Windows auth for this user reaches production; use separate dev login for AI work' 1 0 }
if ($CredTargets.Count -gt 0) { Add-Finding 'Windows Credential Manager' 'Credential Manager' ("Stored credentials by class: " + (($CredTargets | Group-Object Class | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ', ')) 'Informational' 'Currently accessible but no confirmed transmission' 'Agents running as this user can use these (e.g. git credential helper); separate account recommended' $CredTargets.Count 0 }
if ($CompressedFiles -gt 0) { Add-Finding 'Electron/LevelDB stores' 'IndexedDB / Local Storage' "$CompressedFiles compressed LevelDB files: content may not be visible to pattern scan" 'Informational' 'Unable to verify' 'Treat desktop-app stores as potentially containing conversation data; use in-app deletion' $CompressedFiles 0 }

# ---------------------------------------------------------------- write outputs
$Summary = [ordered]@{
  AuditTimestamp = $started.ToString('s'); DurationMin = [math]::Round(((Get-Date) - $started).TotalMinutes, 1); Host = 'redacted'; ScriptMode = 'READ-ONLY'
  Inventory = $Inventory; StorageLocations = $StorageStats; Authentication = $Auth
  McpServers = @($McpServers | Select-Object App, Source, ServerTag, Class, Transport, Launcher, AbsPathArgs, SecretLikeEnvVars)
  ClaudeCodePermissions = $ClaudePerms; CodexPolicy = $CodexPolicy
  EnvSecretLikeVariables = @{ User = @($EnvSecretNames | Where-Object Scope -eq 'User').Count; Machine = @($EnvSecretNames | Where-Object Scope -eq 'Machine').Count }
  CredentialManagerByClass = @($CredTargets | Group-Object Class | ForEach-Object { @{ Class = $_.Name; Count = $_.Count } })
  SecretFiles = @($EnvFiles | Select-Object Project, Location, SecretLikeEntries, Git, Acl)
  Projects = $Projects; Reachability = $Reach
  Sessions = $SessionStats
  DistinctSecretFingerprintsInAiStorage = $SecretFP.Count
  KnownLiveCredentialsFoundInAiStorage = $KnownHit.Count
  WatchlistTermsMatched = "$($WlHit.Count) of $($Watch.Count)"
  ScanLimitations = @{ UnreadableFiles = $Unreadable; SkippedOversize = $Oversize; CompressedLevelDbFiles = $CompressedFiles; MaxFileMB = $MaxFileMB }
}
$Summary | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $OutDir 'summary.json') -Encoding UTF8
$Register | Export-Csv (Join-Path $OutDir 'remediation-register.csv') -NoTypeInformation -Encoding UTF8
$Detail | Export-Csv (Join-Path $RDir 'detail-by-file.csv') -NoTypeInformation -Encoding UTF8
$PathMap.GetEnumerator() | ForEach-Object { [pscustomobject]@{ Tag = $_.Key; RealPath = $_.Value } } | Export-Csv (Join-Path $RDir 'path-map.csv') -NoTypeInformation -Encoding UTF8
$EnvSecretNames | Export-Csv (Join-Path $RDir 'env-secret-names.csv') -NoTypeInformation -Encoding UTF8
$CredTargets | Export-Csv (Join-Path $RDir 'credential-manager-targets.csv') -NoTypeInformation -Encoding UTF8
$McpServers | Export-Csv (Join-Path $RDir 'mcp-servers.csv') -NoTypeInformation -Encoding UTF8
$SecretFP.GetEnumerator() | ForEach-Object { [pscustomobject]@{ Fingerprint = $_.Key; Type = $_.Value.Type; Apps = ($_.Value.Apps.Keys -join ';'); Files = ($_.Value.Files.Keys -join ' | ') } } | Export-Csv (Join-Path $RDir 'secret-fingerprints.csv') -NoTypeInformation -Encoding UTF8

# Markdown report (shareable, aggregate only)
$sb = New-Object Text.StringBuilder
[void]$sb.AppendLine("# AI Data-Exposure Audit - Phase 1 (read-only)`n`nGenerated $($started.ToString('yyyy-MM-dd HH:mm')) | Redacted: aggregate counts and salted tags only.`n")
[void]$sb.AppendLine("## Applications inspected`n`n| Source | Name | Version |`n|---|---|---|")
foreach ($x in $Inventory) { [void]$sb.AppendLine("| $($x.Source) | $($x.Name) | $($x.Version) |") }
[void]$sb.AppendLine("`n## Storage locations`n`n| App | Location | Kind | Files | MB | Last write |`n|---|---|---|---:|---:|---|")
foreach ($x in $StorageStats) { [void]$sb.AppendLine("| $($x.App) | $($x.Location) | $($x.Kind) | $($x.Files) | $($x.SizeMB) | $($x.LastWrite) |") }
[void]$sb.AppendLine("`n## Sessions`n`n| App | Session files | With confidential indicators | With credentials |`n|---|---:|---:|---:|")
foreach ($k in $SessionStats.Keys) { $s = $SessionStats[$k]; [void]$sb.AppendLine("| $k | $($s.Sessions) | $($s.SessionsWithConfidential) | $($s.SessionsWithSecrets) |") }
[void]$sb.AppendLine("`n## Findings by severity`n")
foreach ($g in ($Register | Group-Object Severity)) { [void]$sb.AppendLine("- **$($g.Name)**: $($g.Count)") }
[void]$sb.AppendLine("`nSee remediation-register.csv. Distinct credential fingerprints in AI storage: $($SecretFP.Count). Live credentials (env/.env/user-secrets) found verbatim in AI storage: $($KnownHit.Count). Watchlist terms matched: $($WlHit.Count) of $($Watch.Count).")
[void]$sb.AppendLine("`n## Reachability`n")
foreach ($k in $Reach.Keys) { [void]$sb.AppendLine("- $k : $($Reach[$k] -join ', ')") }
[void]$sb.AppendLine("`n## Limitations`n`n- Local scan only. It cannot show what is held in provider clouds.`n- Compressed LevelDB/IndexedDB blocks ($CompressedFiles files) and encrypted stores may hide matches.`n- Pattern matching gives false positives (e.g. GUID-shaped values) and false negatives (e.g. names not on the watchlist).`n- Unreadable files: $Unreadable; oversize files skipped: $Oversize.")
Set-Content (Join-Path $OutDir 'audit-report.md') $sb.ToString() -Encoding UTF8

Write-Host ''
Write-Host "Done. Shareable (redacted):  $OutDir\summary.json, remediation-register.csv, audit-report.md"
Write-Host "Local only (do NOT share):   $RDir"
Write-Host 'Review the shareable files yourself before sending them to anyone, including an AI assistant.'
