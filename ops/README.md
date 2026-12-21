# Running Cumin Kitchen on the Mac mini

The app runs as the hidden user `_cumin`. It cannot read your home folder.
It starts at boot, as soon as FileVault is unlocked; nobody needs to log in.

1. Install bun and go, then from the repository root, as yourself, run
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

## Backups
02:50: `backup.sh` (as `_cumin`) writes `plantry.db`, `secret.key`,
`images.tar.gz` and `SHA256SUMS` to a dated folder in `Cumin/backups`.
03:00: `offsite.sh` (as you) copies new folders to `OneDrive/claude/_backups`
and checks them. Both keep the newest 14.

## Restore
`sudo "/Library/Application Support/Cumin/ops/restore.sh" <backup folder>`
checks the files, stops the server, moves the current data aside (nothing is
deleted), restores and starts the server again.

## Undo
```
sudo launchctl bootout system/com.cumin-kitchen.server
sudo launchctl bootout system/com.cumin-kitchen.backup
launchctl bootout gui/$(id -u)/com.cumin-kitchen.offsite
```
Then delete those three plist files from /Library/LaunchDaemons and your
Library/LaunchAgents.
