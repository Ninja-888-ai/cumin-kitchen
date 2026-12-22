# Running Cumin Kitchen on the Mac mini

The app runs as the hidden user `_cumin`. It cannot read the private folders in
your home folder (it can still read files that every user may read).
It starts at boot, as soon as FileVault is unlocked; nobody needs to log in.

1. Install bun and go (on this mini, Go is under `~/Claude/_tools/go1.26.12` and is not on PATH: put its `bin` folder on PATH first), then from the repository root, as yourself, run
   `ops/install-mini.sh`. It builds the app, then asks for your admin password
   once to install it (`ops/install-system.sh`). Read that script first.
2. Open `http://mini-monster.local:8080` on a device on the home Wi-Fi.
3. After a `git pull`, run `ops/install-mini.sh` again. Data and settings stay.
4. The first install copies data from the old per-user install
   (`CuminKitchen` in your Library) and leaves the old folder in place.
   Delete it after you check the app. Log out and in once, so your account's
   new membership of group `_cumin` lets the OneDrive copy read the backups.

## Where things are
- Program, scripts, settings: `/Library/Application Support/Cumin` (root owns them).
- Data: `/Library/Application Support/Cumin/data` (only `_cumin` can read it).
- Logs: `/Library/Logs/Cumin`, and the OneDrive copy log in your Library/Logs.

## When something goes wrong
1. Server log: `/Library/Logs/Cumin/server.log` (JSON lines; the household user can read it through group `_cumin`). Errors: `grep '"level":"ERROR"' /Library/Logs/Cumin/server.log`. Every request is a `http.request` line with its status.
2. A failed plan run logs only `ai.run.end` with an `error_key` (for example `error.plan.hard_rule_open`). The reason is in the run record: in the app under Settings → Assistant → Insights, or `curl http://mini-monster.local:8080/api/ai/runs?kind=generate&limit=10`, then `/api/ai/runs/<id>`. Its `notes` say what is open; the `plan.evaluation` step lists the issues (`severity: violation` blocks saving) and the plates.
3. Is the new version live? `curl http://mini-monster.local:8080/` names a `assets/index-<hash>.js`; it matches the one `ops/install-mini.sh` printed in its build. The install log line also names the commit.
4. Read the live database only through the app's API. Never write to it by hand: use the app, and back up first for anything large.

## Backups
02:50: `backup.sh` (as `_cumin`) writes `plantry.db`, `secret.key`,
`images.tar.gz` and `SHA256SUMS` to a dated folder in `Cumin/backups`.
At login and every hour: `offsite.sh` (as you) copies new or damaged folders
to `OneDrive/claude/_backups/Cumin` and checks them. Both keep the newest 14.
Nothing else in `claude/_backups` is touched.

## Restore
`sudo "/Library/Application Support/Cumin/ops/restore.sh" <backup folder>`
checks the backup (checksums, no links, only images/ in the archive), builds
and checks a new data folder, stops the server, swaps the folders and starts
it again. If the server is not healthy it puts the old data back. Nothing is
deleted. For a OneDrive backup, copy the folder to a local folder first.

## Undo
```
sudo launchctl bootout system/com.cumin-kitchen.server
sudo launchctl bootout system/com.cumin-kitchen.backup
launchctl bootout gui/$(id -u)/com.cumin-kitchen.offsite
```
Then delete those three plist files from /Library/LaunchDaemons and your
Library/LaunchAgents.

## Recipe import
Adding recipes from scanned PDFs: method, scripts and app quirks are in
`ops/recipe-import/README.md`. Recipe data never goes into git.
