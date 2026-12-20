# Devdesk Local 1.0.0 verification

The packaged app was tested on Debian Linux x86-64 with disposable workspaces. These checks cover the local tracker. The archived projects inside Artifacts keep their own release evidence.

| Check | Result |
| --- | --- |
| Direct ZIP installation and Bash entry point | Passed |
| Running with a space in the installation path | Passed |
| Start, status, repeat start, restart and stop | Passed |
| Automatic fallback when a port is occupied | Passed |
| Initial catalog of 9 separate projects and 98 entries | Passed |
| Download and SHA-256 check of all 39 packaged files over HTTP | Passed |
| Login key, restart invalidation, origin and host checks | Passed |
| Explicit project links and isolation of uploads | Passed |
| Create, edit, delete, stale changes, invalid dates and verification evidence | Passed |
| Multi-part storage and retrieval of a file larger than 1 MiB | Passed |
| Live backup, offline restore, rejection of an invalid database and repeat install | Passed |
| Preserve unrelated folders and refuse to replace an active installation | Passed |
| Search, date range, platform and version filters, daily review and separate project data | Passed |
| React rendering, two-release comparison and session handling against the local HTTP service | Passed |

The integration tests use real SQLite storage, HTTP requests and temporary test files. The React check used server-side rendering and the local request functions. Native Android browser launch, Android storage permission prompts, Android background process behavior and Ubuntu desktop launch remain unverified.
