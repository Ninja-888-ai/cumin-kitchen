# Running Cumin Kitchen on the Mac mini

1. Install bun and go, then from the repository root run `ops/install-mini.sh`.
   The first run writes `~/Library/Application Support/CuminKitchen/cumin.conf`.
   Check it, then run the script again.
2. Open `http://mini-monster.local:8080` on a device on the home Wi-Fi.
   macOS asks once to allow incoming connections for `plantry`: allow.
3. After a `git pull`, run `ops/install-mini.sh` again. Data and settings stay.

## Start after a reboot
The server is a launchd agent of the user `lilmonster`. It starts when that
user logs in. For start after a power cut, turn on automatic login for that
user (System Settings > Users & Groups). FileVault blocks automatic login.

## Backups
Every day at 03:00, `backup.sh` writes `plantry.db`, `secret.key`,
`images.tar.gz` and `SHA256SUMS` to a dated folder in
`OneDrive/claude/_backups` and keeps the newest 14. If the mini is asleep at
03:00, launchd runs it at wake. Log: `~/Library/Logs/com.cumin-kitchen.backup.log`.
Run one now: `~/Library/Application\ Support/CuminKitchen/ops/backup.sh`.

## Restore
`~/Library/Application\ Support/CuminKitchen/ops/restore.sh <backup folder>`
checks the checksums and the database, stops the server, moves the current
data to `CuminKitchen.before-restore-<time>` (nothing is deleted), restores
and starts the server again.
