using WhisperSubs.Controller;
using Xunit;

namespace WhisperSubs.Tests
{
    public class PathMatchTests
    {
        [Fact]
        public void DifferentMountRootsMatchOnTheTrailingParts()
        {
            Assert.Equal(3, PathMatch.TrailingParts("/data/tv/Becker/Season 2/e.mp4", "/mnt/NAS/TV/Becker/Season 2/e.mp4"));
            Assert.Equal(
                "/mnt/NAS/TV/Becker/Season 2/e.mp4",
                PathMatch.Best("/data/tv/Becker/Season 2/e.mp4", new[] { "/mnt/NAS/TV/Other/Season 2/e.mp4", "/mnt/NAS/TV/Becker/Season 2/e.mp4" }));
        }

        [Fact]
        public void FileNameAloneIsNotEnough()
        {
            Assert.Null(PathMatch.Best("/data/a/e.mp4", new[] { "/mnt/b/e.mp4" }));
        }

        [Fact]
        public void EqualBestMatchesAreRefused()
        {
            Assert.Null(PathMatch.Best("/x/Season 1/e.mp4", new[] { "/a/Season 1/e.mp4", "/b/Season 1/e.mp4" }));
        }

        [Fact]
        public void DifferentFileNamesNeverMatch()
        {
            Assert.Equal(0, PathMatch.TrailingParts("/a/b/e.mkv", "/a/b/e.mp4"));
        }
    }
}
