# Hosting (not deployed)
`npm run build` writes `dist/` (about 5.6 MB including MP3 fallbacks; first load about 1.7 MB). It is plain static files with relative paths, so it works at a domain root or in a sub-folder.
For a private game use host-level access control (for example password protection on your static host or a reverse proxy). An unlisted link or a client-side password is not private. There is no server code and no analytics. Saves live in each browser's localStorage and do not move between domains.
The generated art and sound are not committed to the repository: run `python3 tools/gen_assets.py` and `python3 tools/gen_audio.py` before `npm run build` on your build machine.
