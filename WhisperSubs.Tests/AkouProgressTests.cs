using WhisperSubs.Providers;
using Xunit;

namespace WhisperSubs.Tests;

/// <summary>akou's running-job progress, read from each poll for the status page.</summary>
public class AkouProgressTests
{
    [Fact]
    public void RunningJob_GivesStageDoneAndTotal()
    {
        var p = RemoteWhisperProvider.ParseAkouProgress(
            "{\"id\":\"job_1\",\"status\":\"running\",\"progress\":{\"stage\":\"transcribe\",\"done_s\":96.5,\"total_s\":600}}");
        Assert.NotNull(p);
        Assert.Equal("transcribe", p!.Value.Stage);
        Assert.Equal(96.5, p.Value.Done);
        Assert.Equal(600, p.Value.Total);
    }

    [Fact]
    public void DecodeStage_HasNoTotalYet()
    {
        var p = RemoteWhisperProvider.ParseAkouProgress(
            "{\"status\":\"running\",\"progress\":{\"stage\":\"decode\",\"done_s\":0,\"total_s\":null}}");
        Assert.NotNull(p);
        Assert.Equal("decode", p!.Value.Stage);
        Assert.Null(p.Value.Total);
    }

    [Theory]
    [InlineData("{\"id\":\"job_1\",\"status\":\"queued\"}")]
    [InlineData("{\"progress\":\"half\"}")]
    [InlineData("{\"progress\":{\"done_s\":5}}")]
    [InlineData("not json")]
    public void NoUsableProgress_IsNull(string json)
        => Assert.Null(RemoteWhisperProvider.ParseAkouProgress(json));
}
