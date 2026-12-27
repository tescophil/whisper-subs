<p align="center">
  <img src="docs/images/banner.svg" alt="WhisperSubs" width="900"/>
</p>

<p align="center">
  <a href="https://github.com/GeiserX/whisper-subs/releases"><img src="https://img.shields.io/github/v/release/GeiserX/whisper-subs?style=flat-square&logo=github&color=F2B33D" alt="Release"></a>
  <a href="https://github.com/GeiserX/whisper-subs/actions/workflows/build-release.yml"><img src="https://img.shields.io/github/actions/workflow/status/GeiserX/whisper-subs/build-release.yml?branch=main&style=flat-square&label=tests" alt="Tests"></a>
  <a href="https://github.com/GeiserX/whisper-subs/blob/main/LICENSE"><img src="https://img.shields.io/github/license/GeiserX/whisper-subs?style=flat-square" alt="License"></a>
  <a href="https://github.com/GeiserX/whisper-subs/stargazers"><img src="https://img.shields.io/github/stars/GeiserX/whisper-subs?style=flat-square" alt="Stars"></a>
  <a href="https://codecov.io/gh/GeiserX/whisper-subs"><img src="https://img.shields.io/codecov/c/github/GeiserX/whisper-subs?style=flat-square" alt="Coverage"></a>
  <a href="https://owndata.club/projects/jellyfin/"><img src="https://owndata.club/assets/badge/member.svg" alt="Member of OwnDataClub"></a>
</p>

## About this fork

<p align="center">
  <img src="docs/images/whisper-subs-logo.png" alt="Jellyfin Whisper Subs Plugin" width="720"/>
</p>

**[tescophil/whisper-subs](https://github.com/tescophil/whisper-subs)** is a fork of [GeiserX/whisper-subs](https://github.com/GeiserX/whisper-subs) that keeps the original engine and makes the plugin simpler to set up and to watch, especially with an [akou](https://github.com/GeiserX/akou) server on another machine. Everything below "About this fork" is the original project's README, and its install steps point at the original plugin.

**To install this fork**, add this repository in Jellyfin under **Dashboard > Plugins > Repositories**:

```
https://github.com/tescophil/whisper-subs/releases/latest/download/manifest.json
```

Then install **WhisperSubs** from the catalogue. After an update, restart the Jellyfin service itself (for example `sudo systemctl restart jellyfin`) rather than restarting from the dashboard, and reload the browser page (Ctrl+F5).

**Want the other plugins too?** Use this address instead, in the same place. It lists WhisperSubs together with BBC TV, Pluto TV, Plex TV, Now and Next and Stream Monitor, so one repository covers them all ([jellyfin-plugins](https://github.com/tescophil/jellyfin-plugins)):

```
https://raw.githubusercontent.com/tescophil/jellyfin-plugins/main/manifest.json
```

### A new settings page

- **Whisper Subs** in the sidebar, with a closed-caption icon, opens a dashboard with the plugin's logo, its name and a chip showing whether the transcription server is ready.
- Only two tabs by default: **Status** and **Log**. **Show advanced** adds **Settings**, the engine's own tab, the finer settings (Files, Timing, Detection, Queue, Requests) and **Classic menu**, which is the original settings page, unchanged.
- **Settings** has three parts: **Transcription service** (Local engine or Remote engine), **What to make** and **When to run**. Choosing an engine shows only that engine's tab.
- **Remote engine** holds the akou server's address and key, a **Test connection** button that reports akou's version, its models and whether the fast model is installed, a choice between the **best** model (Qwen3-ASR) and the **fast** one (Parakeet, about eight times faster than best on a CPU), and the akou setup commands, including fetching the fast model.

### Status tab

- The title being worked on, named in full (for example "Becker, Season 2, Episode 9, Hate Thy Neighbor"), with a live progress bar fed by akou's own progress reports: what stage it is at, how far through, and an estimate of the time left.
- Counts of queued, done and failed titles, and an **Up next** list in run order. A ✕ removes a single title, and **Clear queue** (pressed twice to confirm) empties the queue.
- A line about the akou server: whether it is ready, whether it translates, and how many jobs it has.
- A warning, with a **Stop them** button, when akou is still working on jobs a previous run of the plugin left behind. A separate warning appears when akou is running WhisperSubs jobs that this copy of the plugin did not send, such as from another Jellyfin using the same key.

### Log tab

- The plugin's own event log, colour-coded by kind: requests, titles queued, started, audio sent to the server and results received (with akou job ids, sizes and timings), subtitles saved, titles skipped and why, failures, warnings and daily-task runs.
- Filter pills for each kind, **Keep scrolled to the newest**, **Copy**, **Clear** (pressed twice to confirm), and a switch to view Jellyfin's own log file instead. The last 3,000 events are kept across restarts.

### Title pages

- The extra Subtitles button and the "Translate into…" drop-down are gone. Subtitles are asked for from the title's ⋮ menu (**Generate Subtitles** for admins, **Request Subtitles** for users when requests are on).
- The menu entry only appears on things with audio to transcribe: films, episodes, videos, seasons, shows, collections and music. Live TV channels, guide programmes, people and the like no longer get it.
- The entry is greyed out while subtitles are queued or being made, and when the title already has them. A season or show is greyed out only when every episode in it has subtitles or is waiting for them.
- A **Subtitles requested** note stays on the title's page until the subtitle is ready, also after leaving and coming back. It changes to "Subtitles nearly ready…", and the page reloads by itself once Jellyfin lists the new subtitle track.
- Asking for a season or show queues only the episodes without subtitles, and a message says how many were queued and how many already had them.

### Asking for subtitles from other programs

- `POST /Plugins/WhisperSubs/GenerateByPath?path=<file>`, authorised with a Jellyfin API key, lets another program (a transcoder, a download manager) ask for subtitles when it has finished with a file. The path may use that machine's mount point: the end of the path is matched against the library. If Jellyfin has not added the file yet, the plugin looks again every 30 seconds for up to 30 minutes (`waitMinutes=`). Titles that already have subtitles are left alone unless `force=true` is added.

### Fixes and behaviour changes

- **Restarting Jellyfin from the dashboard no longer leaves the old copy of the plugin running.** That kind of restart keeps the Jellyfin process and loads the plugin again, and the old copy used to carry on sending work to akou out of sight while Status showed Idle. Its running titles now go back in the queue and their akou jobs are stopped.
- Leftover akou jobs are judged by when the plugin loaded, not when the process started, so stopping them no longer loops.
- akou jobs are checked every 10 seconds instead of every 60, so progress shows almost at once.
- A title the daily task is already working on cannot be queued a second time beside it.
- **A title is skipped when its subtitle file is in the folder, even if Jellyfin has not listed it yet.** The queue used to ask only Jellyfin, which adds a new recording to the library before it reads the subtitles next to it. The check also applies when an earlier attempt left an unfinished WhisperSubs file.
- An akou row with no model chosen uses **best**, instead of an unrelated older setting.
- The item-page script carries the plugin's version in its address, so browsers fetch the new one after an update.

### Builds and releases

- This fork has its own GitHub Actions workflow. Every change on `main` is built, tested and published as a release (version `4.18.0.N`), with the plugin catalogue file attached to the latest release, so Jellyfin sees an update within minutes.
- The local Whisper engine and its models still download from the original project's releases.

**WhisperSubs** is a Jellyfin plugin that writes subtitles for the titles in your library that have none, by transcribing their audio with local AI models. Download providers such as OpenSubtitles only serve what someone has uploaded, and Bazarr's Whisper path needs a second service running beside it; WhisperSubs runs inside Jellyfin and makes the subtitle from the audio, in the audio's own language, and can translate it into English or, from English audio, into 24 more languages. Transcription runs on hardware you control: an [akou](https://github.com/GeiserX/akou) server next to Jellyfin by default, or this Jellyfin server itself, plus any workers you add, and your media never reaches a third-party cloud unless you deliberately configure one.

<p align="center"><img src="docs/images/screenshots/playback.jpg" alt="Tears of Steel playing in Jellyfin with the subtitle track WhisperSubs made from its audio" width="880"></p>

## Features

- A title with no subtitles gets one in the language of its audio, saved next to the file as `Movie.es.WhisperSubs.srt`, and the title is refreshed at once so the player offers the track right away.
- A film in a language you do not speak gets an English subtitle too; English audio can also get subtitles in 24 European languages (Canary, experimental).
- A film with a few lines of foreign dialogue gets a forced subtitle that covers only those lines.
- A title you ask for jumps ahead of the nightly sweep. Your users can ask too, and a request costs no CPU until you approve it.
- **Generate Subtitles** sits in every title's ⋮ menu. While it works, the title's page shows "Subtitles requested"; when the subtitle is ready the page reloads and Jellyfin's own subtitle menu lists it.
- The engine and a model download from the settings page on Linux (macOS and Windows servers install `whisper-cli` themselves), and a GPU is used when there is one: CUDA, Vulkan or ROCm.
- One switch swaps the transcription model for Qwen3-ASR 1.7B (experimental), run through CrispASR; detection and English translation stay on Whisper.
- Transcription can spread across your own workers or a hosted endpoint, free workers first.
- An interrupted job resumes from its last timestamp, and the daily sweep skips what it already checked.
- Music libraries can get `.lrc` lyrics (experimental), and vocal separation can clean noisy audio before transcription (optional).

## Quick start

1. Start an akou server next to Jellyfin, fetch its Qwen3-ASR model and make a key for the plugin:

   ```bash
   docker network create akou-net
   docker network connect akou-net jellyfin   # your Jellyfin container's name
   docker run -d --name akou --network akou-net -e AKOU_BEHIND_PROXY=true \
     -v akou-data:/data -v akou-models:/models drumsergio/akou:1.2.4
   docker exec akou akou models pull best
   docker exec akou akou keys create --name whisper-subs --scope jobs
   ```

   akou refuses to start on a container's open address unless `AKOU_BEHIND_PROXY=true` says something else guards it. Here nothing publishes the port, so only containers on `akou-net` reach it.

2. In Jellyfin, go to **Dashboard** > **Plugins** > **Repositories** and add `https://geiserx.github.io/whisper-subs/manifest.json`.
3. Install **WhisperSubs** from **Catalog** and restart Jellyfin.
4. Open **Dashboard** > **Plugins** > **My Plugins** > **WhisperSubs**. Under **Connect an akou server**, enter the URL (`http://akou:8476`, the container's name on the shared network) and the `ak_` key, press **Test**, then **Save**. Press **Generate Subtitles** on any title.

A few minutes later the player offers a subtitle track named **WhisperSubs**, and `<title>.<lang>.WhisperSubs.srt` sits next to the media file. akou covers 30 languages, names the language of untagged titles and, from the akou release with its translate task, makes the English translation too. Forced subtitles and the other languages need the local Whisper engine, and so does English translation with an older akou: open **Transcribe on this server instead** on the same page to download it, or skip akou and use that engine alone, as the [setup guide](https://geiserx.github.io/whisper-subs/docs/setup/) explains; on a macOS or Windows server you install `whisper-cli` yourself and set its path. It runs on Jellyfin 10.11 and 12.1, with or without a GPU.

## Documentation

Everything past this page lives at **[geiserx.github.io/whisper-subs](https://geiserx.github.io/whisper-subs/)**.

- [Setup guide](https://geiserx.github.io/whisper-subs/docs/setup/): the engine and model downloads, container libraries, GPU passthrough, vocal separation
- [Choosing a binary variant](https://geiserx.github.io/whisper-subs/choosing-a-variant/): which of the seven builds your CPU and GPU can run, exit code 132
- [Platform-specific installs](https://geiserx.github.io/whisper-subs/install-topologies/): TrueNAS SCALE, Proxmox LXC, Synology DSM, unRAID, Docker Compose
- [Settings reference](https://geiserx.github.io/whisper-subs/configuration/): every setting, what it does, its default
- [Remote workers](https://geiserx.github.io/whisper-subs/remote-workers/): the worker pool, the worker container, Groq, OpenAI or OpenRouter as a backend
- [Diagnostics](https://geiserx.github.io/whisper-subs/diagnostics/): the status and queue endpoints, API keys, what a useful bug report contains
- [Limitations](https://geiserx.github.io/whisper-subs/limitations/): what it cannot do, and why
- [Features in detail](https://geiserx.github.io/whisper-subs/features/): output files, subtitle modes, user requests, models, the in-page button
- [API and internals](https://geiserx.github.io/whisper-subs/api-and-internals/): the REST endpoints and how a subtitle gets made

Planned work is in [ROADMAP.md](ROADMAP.md).

## Related projects

- [smart-covers](https://github.com/GeiserX/smart-covers): cover extraction for books, audiobooks, comics, magazines and music libraries, with online fallback
- [quality-gate](https://github.com/GeiserX/quality-gate): restrict users to specific media versions based on configurable path-based policies
- [quality-gate-encoder](https://github.com/GeiserX/quality-gate-encoder) (formerly jellyfin-encoder): automatic 720p HEVC, H.264 or AV1 copies with hardware acceleration
- [jellyfin-telegram-channel-sync](https://github.com/GeiserX/jellyfin-telegram-channel-sync): sync Jellyfin access with Telegram channel membership

## License

[GPL-3.0-or-later](LICENSE). Supported by yskaa001.
