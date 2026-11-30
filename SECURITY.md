# Security

## Reporting a vulnerability

If you find a security problem in Captu, please don't open a public issue.
Report it privately through the **Security** tab of this repository
("Report a vulnerability"). We'll reply within a week and keep you posted
until it's fixed.

Include what you found, how to reproduce it and the Captu version you use
(Settings → About).

## Supported versions

We fix security problems in the latest released version. Captu updates itself,
so keeping it up to date is enough.

## How Captu protects you

- **Nothing leaves your computer.** Captu has no accounts, analytics or
  telemetry. Captures, notes and settings stay on your disk. Text recognition
  uses the OCR engine built into Windows.
- **Signed updates.** Every update is signed with a key only Tiny Studio holds.
  Captu checks that signature before installing anything and rejects updates
  that don't match.
- **Locked down interface.** The app only loads its own files. A content
  security policy blocks remote scripts, and each window only has the
  permissions it needs.
- **Verifiable downloads.** Each release publishes the SHA-256 of the installer
  in `SHA256SUMS.txt`, so you can check the file you downloaded is the original.
- **Built in the open.** Releases are built by GitHub Actions from the tagged
  source, with pinned action versions and dependency audits on every change.
