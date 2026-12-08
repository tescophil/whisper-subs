using System;
using System.Collections.Generic;
using System.Linq;

namespace WhisperSubs.Controller
{
    /// <summary>
    /// Matches a file path sent by another program (a transcoder, a download manager) to a library item's path when the
    /// two machines mount the media in different places, e.g. <c>/data/tv/Show/Season 1/x.mp4</c> against
    /// <c>/mnt/NAS_Volume_1/tv/Show/Season 1/x.mp4</c>: the trailing parts are compared.
    /// </summary>
    public static class PathMatch
    {
        /// <summary>How many trailing path parts agree (file name first). 0 when the file names differ.</summary>
        public static int TrailingParts(string requested, string candidate)
        {
            var a = Split(requested);
            var b = Split(candidate);
            var n = 0;
            while (n < a.Length && n < b.Length && string.Equals(a[a.Length - 1 - n], b[b.Length - 1 - n], StringComparison.Ordinal))
            {
                n++;
            }

            return n;
        }

        /// <summary>
        /// The single best candidate: its file name and at least the folder above it must match, and no other
        /// candidate may match as many parts. Null when nothing qualifies or the best is a tie.
        /// </summary>
        public static string? Best(string requested, IEnumerable<string> candidates)
        {
            string? best = null;
            var bestParts = 1;
            var tie = false;
            foreach (var c in candidates)
            {
                var parts = TrailingParts(requested, c);
                if (parts > bestParts) { best = c; bestParts = parts; tie = false; }
                else if (parts == bestParts && best != null && parts > 1) { tie = true; }
            }

            return tie ? null : best;
        }

        private static string[] Split(string path)
            => (path ?? string.Empty).Replace('\\', '/').Split('/', StringSplitOptions.RemoveEmptyEntries);
    }
}
