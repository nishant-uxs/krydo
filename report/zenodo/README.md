# Zenodo deposit (camera-ready)

1. Tag the commit that matches paper tables: `git tag -a v1.0.0-journal -m "Krydo journal measurement snapshot"`
2. Create a GitHub Release from that tag (or zip the repo without `.env` / secrets).
3. https://zenodo.org → New upload → upload the release zip.
4. Paste metadata from `metadata.json` (title, creators, license MIT, related identifiers).
5. Publish → copy DOI `10.5281/zenodo.XXXXXXX` into `papers/krydo_journal.tex` Data Availability.

Do **not** upload `.env`, private keys, or Firebase service accounts.
