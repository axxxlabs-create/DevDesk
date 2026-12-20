# Devdesk Local 1.0.0

A single-user, offline workspace for media development. This release starts from the published workspace's December 18, 2026 starter records. It contains 9 separate projects, 98 entries and 39 downloadable artifacts. Local changes stay on this device. Later edits made on the hosted site are separate.

## Install on Termux

Download the ZIP to Android's Download folder. If Python is already installed and Termux can read Downloads, run just the last command.

~~~bash
pkg install python
termux-setup-storage
python3 "$HOME/storage/downloads/Devdesk-1.0.0.zip" --open
~~~

Grant the storage prompt before the last command. You can also put the ZIP directly in the Termux home directory and run it there without giving access to shared storage.

## Install on Ubuntu

Use your normal user account. If needed, install Python with sudo apt install python3. Run the following from the account that owns your data.

~~~bash
python3 "$HOME/Downloads/Devdesk-1.0.0.zip" --open
~~~

Python 3.9 or later, SQLite support and Bash are required. All UI assets come with the release. The installer uses Python's built-in ZIP support and needs no pip, virtual environment, Node or database service. No project installer inside the catalog runs during setup.

The launcher defaults to ~/Devdesk, starts on 127.0.0.1 port 8786 and tries up to 20 higher ports if busy. It prints a private link. Open that full link on the same device if the browser does not open automatically. Keep the key and your terminal history private. The key changes at every server restart. Devdesk uses tab session storage and removes the key from the address bar.

For a different starting port, add --port 9088. To install without starting, use --no-start. To select a different private directory, use --prefix "$HOME/Devdesk-test". Use the matching path in the management commands below. Keep the installation in private home storage, away from Android's shared Download folder.

### If you already extracted the ZIP

From the extracted folder containing install.sh, run this command.

~~~bash
bash install.sh --open
~~~

## Manage the service

~~~bash
bash ~/Devdesk/devdesk.sh open
bash ~/Devdesk/devdesk.sh status
bash ~/Devdesk/devdesk.sh stop
bash ~/Devdesk/devdesk.sh start
bash ~/Devdesk/devdesk.sh restart --port 9088
bash ~/Devdesk/devdesk.sh logs
bash ~/Devdesk/devdesk.sh check
~~~

The commands are independent. Use open to launch or reopen the browser. Use start to print the link without launching a browser. If Android stops the background process, use open again. Stop the server to invalidate all active links. Lock tab clears access for just the current tab. The service binds only to the IPv4 loopback interface. Avoid exposing this private workspace over a network. Stored data and backups are unencrypted.

## Use the workspace

- Select a project or expand Utilities. Use the project selector on narrow displays to switch views.
- Choose Add update to record work. Attach up to 10 files per entry, each up to 64 MiB. Verified and resolved results require evidence. Omit passwords, cookies and access tokens.
- Check progress by CMS, Dashboard or Gallery. Percentages show the share of tracked entries verified or resolved. Recorded entries are excluded. Initial priorities are suggestions.
- Select Releases and Compare to review two versions of a project. Use Artifacts to download individual files. Project links are explicit shortcuts and never merge records.
- Use Daily review for the selected Pacific date. Filter by environment and project, copy or download the review, or choose one project and save the review as a log. Open issues carry forward with their current status. The local app does not schedule jobs or poll other software.
- Workspace settings can export JSON records. For a complete set of local changes including uploaded bytes, use backup.

## Back up and restore

~~~bash
bash ~/Devdesk/devdesk.sh backup
~~~

The command prints the path to a checked SQLite snapshot in ~/Devdesk/backups. It includes local records, changes, deleted record history and uploaded files. Keep a private copy of the snapshot and this release ZIP. The 39 original files come from the release ZIP. Removing a record hides it and its file links, but does not securely erase its underlying data.

To move to another device, install this release there with --no-start, copy the saved database, and run the following with your actual backup path. Restore replaces the whole local workspace. Devdesk first saves a safety copy of the current working database. Use only your own trusted snapshots.

~~~bash
bash ~/Devdesk/devdesk.sh stop
bash ~/Devdesk/devdesk.sh restore "$HOME/Downloads/your-backup.sqlite3"
bash ~/Devdesk/devdesk.sh check
bash ~/Devdesk/devdesk.sh open
~~~

For a repeat installation, back up, stop Devdesk, then rerun the ZIP with the same installation path. Your SQLite data remains in ~/Devdesk/data. To remove the app, stop it first, copy your backups outside the installation directory and move the installation folder to your trash.

## Troubleshooting

- If Downloads is inaccessible, use the device file manager to check the file name or move the ZIP to a readable folder. Android may append a number to a repeated download.
- If the page asks for a link, use the current one printed by the open command. A bare server address opens a locked workspace.
- If the port is busy, use the printed address or choose a different port. Use logs to inspect startup errors.
- If you see a conflict after editing in multiple tabs, copy your pending changes before refreshing records in workspace settings.
- Save space for the ZIP, temporary extraction and installed copy. Large uploads and SQLite backups require extra free space. Allow 100 MB for first installation.
- If a package checksum fails, keep your data and download a fresh copy of the original ZIP.

## Source and tests

The app directory contains the Python server, React source in frontend, prebuilt browser files in web, initial records, original release files and third-party notices. For developer use, the UI can be rebuilt in a separate source copy using npm install and npm run build inside frontend. Changed files will differ from the release checksums.

Run the integration suite on a disposable workspace with the following command. It creates and removes a temporary home folder and starts test servers on loopback. Avoid running it from a modified installation with a stale checksum manifest.

~~~bash
python3 ~/Devdesk/app/tests/smoke.py
~~~

Testing ran on x86-64 Debian Linux using Python 3.12 and 3.13. Native Android Termux and Ubuntu installations have not been tested.
