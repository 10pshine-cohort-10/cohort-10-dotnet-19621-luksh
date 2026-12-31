using Microsoft.AspNetCore.SignalR;
using TaskManagement.Api.Services;

namespace TaskManagement.Api.Hubs;

public class SignalRTaskNotifier : ITaskNotifier
{
    private readonly IHubContext<TasksHub> _hub;
    private readonly ILogger<SignalRTaskNotifier> _logger;

    public SignalRTaskNotifier(IHubContext<TasksHub> hub, ILogger<SignalRTaskNotifier> logger)
    {
        ArgumentNullException.ThrowIfNull(hub);
        ArgumentNullException.ThrowIfNull(logger);

        _hub = hub;
        _logger = logger;
    }

    public async Task TaskChangedAsync(TaskChangeKind kind, int taskId, IEnumerable<int?> assignedUserIds)
    {
        var groups = assignedUserIds
            .OfType<int>()
            .Select(TasksHub.UserGroup)
            .Append(TasksHub.AdminsGroup)
            .Distinct()
            .ToList();

        try
        {
            await _hub.Clients.Groups(groups)
                .SendAsync(TasksHub.TaskChangedEvent, new TaskChangedMessage(kind.ToString(), taskId));
        }
        catch (Exception ex)
        {
            // A failed push must never fail the task change that already succeeded.
            _logger.LogWarning(ex, "Could not send the change notification for task {TaskId}", taskId);
        }
    }
}