using System;
using System.Collections.Generic;
using System.Diagnostics.CodeAnalysis;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;

namespace WhisperSubs.Controller
{
    /// <summary>
    /// The plugin's own event log: what it is doing, in plain words, for the settings page's Log tab.
    /// Separate from Jellyfin's log, which is technical and shared with every other part of the server.
    /// Kept in memory (the last <see cref="MaxEvents"/>) and appended to <c>events.jsonl</c> in the plugin's
    /// data folder, so it survives a restart. Never throws: a log that cannot be written is not worth
    /// failing a subtitle for.
    /// </summary>
    public static class PluginEvents
    {
        /// <summary>Event kinds; the page colours each one.</summary>
        public static class Kind
        {
            public const string Request = "request";   // someone asked for subtitles
            public const string Queued = "queued";     // a title joined the queue
            public const string Started = "started";   // work on a title began
            public const string Sent = "sent";         // audio went to the transcription server
            public const string Received = "received"; // a result came back from it
            public const string Saved = "saved";       // a subtitle file was written
            public const string Skipped = "skipped";   // nothing to do for a title, and why
            public const string Failed = "failed";     // something went wrong
            public const string Warning = "warning";   // worth knowing, not fatal
            public const string Info = "info";         // progress detail
            public const string Task = "task";         // the daily task started or ended
        }

        public sealed record Entry(long Seq, DateTime Time, string Kind, string? Title, string Message);

        public const int MaxEvents = 3000;
        private const long MaxFileBytes = 2 * 1024 * 1024;

        private static readonly object Gate = new();
        private static readonly LinkedList<Entry> Ring = new();
        private static long _seq;
        private static string? _path;
        private static bool _loaded;

        private static readonly AsyncLocal<string?> CurrentTitleLocal = new();

        /// <summary>
        /// The title the current job is working on. Set where a job starts; every event added further down
        /// the same call chain (the akou provider, say, which never sees the item) is tagged with it.
        /// </summary>
        public static string? CurrentTitle
        {
            get => CurrentTitleLocal.Value;
            set => CurrentTitleLocal.Value = value;
        }

        /// <summary>Where events are kept on disk. Called once at plugin start.</summary>
        [ExcludeFromCodeCoverage(Justification = "File I/O")]
        public static void Init(string dataFolder)
        {
            lock (Gate)
            {
                try
                {
                    Directory.CreateDirectory(dataFolder);
                    _path = Path.Combine(dataFolder, "events.jsonl");
                    if (_loaded) return;
                    _loaded = true;
                    if (!File.Exists(_path)) return;

                    var lines = File.ReadAllLines(_path);
                    foreach (var line in lines.Skip(Math.Max(0, lines.Length - MaxEvents)))
                    {
                        try
                        {
                            var e = JsonSerializer.Deserialize<Entry>(line);
                            if (e == null) continue;
                            Ring.AddLast(e);
                            if (e.Seq > _seq) _seq = e.Seq;
                        }
                        catch (JsonException)
                        {
                            // A half-written last line after a crash: skip it.
                        }
                    }

                    if (new FileInfo(_path).Length > MaxFileBytes)
                    {
                        File.WriteAllLines(_path, Ring.Select(e => JsonSerializer.Serialize(e)));
                    }
                }
                catch (Exception)
                {
                    // Unreadable or unwritable: run with memory only.
                }
            }
        }

        /// <summary>Records an event. <paramref name="title"/> defaults to <see cref="CurrentTitle"/>.</summary>
        public static void Add(string kind, string message, string? title = null)
        {
            try
            {
                lock (Gate)
                {
                    var entry = new Entry(++_seq, DateTime.UtcNow, kind, title ?? CurrentTitle, message);
                    Ring.AddLast(entry);
                    while (Ring.Count > MaxEvents) Ring.RemoveFirst();
                    if (_path != null)
                    {
                        try
                        {
                            File.AppendAllText(_path, JsonSerializer.Serialize(entry) + "\n");
                            if (_seq % 500 == 0 && new FileInfo(_path).Length > MaxFileBytes)
                            {
                                File.WriteAllLines(_path, Ring.Select(e => JsonSerializer.Serialize(e)));
                            }
                        }
                        catch (Exception)
                        {
                            // Disk trouble: keep the event in memory.
                        }
                    }
                }
            }
            catch (Exception)
            {
                // Never let logging break a job.
            }
        }

        /// <summary>Events after <paramref name="afterSeq"/>, oldest first, at most <paramref name="max"/> (the newest).</summary>
        public static IReadOnlyList<Entry> Since(long afterSeq, int max)
        {
            lock (Gate)
            {
                var list = Ring.Where(e => e.Seq > afterSeq).ToList();
                return list.Count > max ? list.GetRange(list.Count - max, max) : list;
            }
        }

        /// <summary>Clears the log (memory and file).</summary>
        [ExcludeFromCodeCoverage(Justification = "File I/O")]
        public static void Clear()
        {
            lock (Gate)
            {
                Ring.Clear();
                try
                {
                    if (_path != null && File.Exists(_path)) File.Delete(_path);
                }
                catch (Exception)
                {
                    // Leave the file; memory is clear.
                }
            }
        }

        /// <summary>"4:05" or "1:02:03" for a number of seconds.</summary>
        public static string Clock(double seconds)
        {
            var t = TimeSpan.FromSeconds(Math.Max(0, Math.Round(seconds)));
            return t.TotalHours >= 1 ? $"{(int)t.TotalHours}:{t.Minutes:00}:{t.Seconds:00}" : $"{t.Minutes}:{t.Seconds:00}";
        }

        /// <summary>"12 s", "4 min 5 s", "1 h 2 min".</summary>
        public static string Duration(TimeSpan d)
        {
            if (d.TotalSeconds < 60) return $"{Math.Max(0, (int)Math.Round(d.TotalSeconds))} s";
            if (d.TotalHours < 1) return $"{(int)d.TotalMinutes} min {d.Seconds} s";
            return $"{(int)d.TotalHours} h {d.Minutes} min";
        }

        /// <summary>"820 KB", "9.4 MB".</summary>
        public static string Size(long bytes)
            => bytes >= 1024 * 1024 ? $"{bytes / 1024d / 1024d:F1} MB" : $"{Math.Max(1, bytes / 1024)} KB";
    }
}
