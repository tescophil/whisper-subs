using System;
using System.Diagnostics.CodeAnalysis;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace WhisperSubs.Controller
{
    /// <summary>
    /// Stops this copy of the plugin's work when Jellyfin's host stops. A restart from the dashboard does not end
    /// the process: Jellyfin builds a new host in the same process and loads the plugin again, and the old copy's
    /// dispatcher, daily task and akou jobs used to carry on beside the new one, unseen by its Status page.
    /// Cancelling here puts each running title back in the saved queue (the new copy picks it up, resuming from
    /// the partial file) and deletes its akou job.
    /// </summary>
    [ExcludeFromCodeCoverage(Justification = "Host lifetime wiring")]
    public sealed class QueueShutdownService : IHostedService
    {
        private readonly ILogger<QueueShutdownService> _logger;

        public QueueShutdownService(ILogger<QueueShutdownService> logger)
        {
            _logger = logger;
        }

        public Task StartAsync(CancellationToken cancellationToken) => Task.CompletedTask;

        public async Task StopAsync(CancellationToken cancellationToken)
        {
            var queue = SubtitleQueueService.Instance;
            _logger.LogInformation("[WhisperSubs] Jellyfin is stopping: stopping subtitle work and putting running titles back in the queue");
            PluginEvents.Add(PluginEvents.Kind.Info, "Jellyfin is stopping or restarting: running titles go back in the queue and their akou jobs are stopped", string.Empty);
            queue.Shutdown();
            try
            {
                // Long enough for each job's finally to delete its akou job and save the queue.
                await queue.WaitForIdleAsync(TimeSpan.FromSeconds(15)).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "[WhisperSubs] Waiting for subtitle work to stop failed");
            }
        }
    }
}
