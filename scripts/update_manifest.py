#!/usr/bin/env python3
"""Adds one release to manifest.json (the Jellyfin plugin repository file), newest first."""
import json, sys, datetime, os

version, zip_path, checksum, repo = sys.argv[1:5]
path = "manifest.json"
try:
    with open(path) as f:
        manifest = json.load(f)
except (OSError, ValueError):
    manifest = []
if not manifest or manifest[0].get("owner") != repo.split("/")[0]:
    manifest = [{
        "guid": "97124bd9-c8cd-4a53-a213-e593aa3fef52",
        "name": "WhisperSubs",
        "description": "Subtitles for your library from an akou server or local Whisper, with a simpler settings page.",
        "overview": "WhisperSubs with a Status / Log / Settings page. Fork of GeiserX/whisper-subs.",
        "owner": repo.split("/")[0],
        "category": "Subtitles",
        "versions": [],
    }]
# The catalog card's picture (Jellyfin reads imageUrl from the repository manifest).
manifest[0]["imageUrl"] = f"https://raw.githubusercontent.com/{repo}/main/Web/thumb.png"
entry = {
    "version": version,
    "changelog": f"https://github.com/{repo}/releases/tag/v{version}",
    "targetAbi": "10.11.0.0",
    "sourceUrl": f"https://github.com/{repo}/releases/download/v{version}/{os.path.basename(zip_path)}",
    "checksum": checksum,
    "timestamp": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
}
versions = [v for v in manifest[0]["versions"] if v.get("version") != version]
manifest[0]["versions"] = [entry] + versions
with open(path, "w") as f:
    json.dump(manifest, f, indent=2)
    f.write("\n")
