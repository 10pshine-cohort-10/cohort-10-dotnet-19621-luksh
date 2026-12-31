using Microsoft.Extensions.Logging.Abstractions;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Services;

namespace TaskManagement.Api.Tests;

public class TaskNotificationTests : IDisposable
{
    private readonly TestDatabase _db = new();
    private readonly RecordingNotifier _notifier = new();
    private readonly TaskService _service;

    public TaskNotificationTests()
    {
        _service = new TaskService(_db.Context, NullLogger<TaskService>.Instance, _notifier);
    }

    public void Dispose()
    {
        _db.Dispose();
        GC.SuppressFinalize(this);
    }

    private sealed record Notification(TaskChangeKind Kind, int TaskId, int?[] UserIds);

    private sealed class RecordingNotifier : ITaskNotifier
    {
        public List<Notification> Sent { get; } = [];

        public Task TaskChangedAsync(TaskChangeKind kind, int taskId, IEnumerable<int?> assignedUserIds)
        {
            Sent.Add(new Notification(kind, taskId, assignedUserIds.ToArray()));
            return Task.CompletedTask;
        }
    }

    // Creates a task and forgets the "created" notification, so a test only sees its own action.
    private async Task<TaskResponse> CreateTaskForAsync(int userId)
    {
        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Write report", Priority = TaskPriority.Medium },
            userId,
            isPrivileged: false);

        _notifier.Sent.Clear();
        return result.Value!;
    }

    [Fact]
    public async Task Create_NotifiesTheAssignee()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Write report", Priority = TaskPriority.Medium },
            user.Id,
            isPrivileged: false);

        var sent = Assert.Single(_notifier.Sent);
        Assert.Equal(TaskChangeKind.Created, sent.Kind);
        Assert.Equal(result.Value!.Id, sent.TaskId);
        Assert.Equal(new int?[] { user.Id }, sent.UserIds);
    }

    [Fact]
    public async Task Update_NotifiesThePreviousAndTheNewAssignee()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var task = await CreateTaskForAsync(user.Id);

        var result = await _service.UpdateAsync(
            task.Id,
            new TaskUpdateRequest
            {
                Title = "Moved",
                Status = TaskItemStatus.Pending,
                Priority = TaskPriority.Low,
                AssignedToUserId = other.Id
            },
            user.Id,
            isPrivileged: true);

        Assert.Equal(ServiceStatus.Success, result.Status);
        var sent = Assert.Single(_notifier.Sent);
        Assert.Equal(TaskChangeKind.Updated, sent.Kind);
        Assert.Equal(task.Id, sent.TaskId);
        Assert.Equal(new int?[] { user.Id, other.Id }, sent.UserIds);
    }

    [Fact]
    public async Task UpdateStatus_NotifiesStatusChanged()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskForAsync(user.Id);

        await _service.UpdateStatusAsync(
            task.Id,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            user.Id,
            isPrivileged: false);

        var sent = Assert.Single(_notifier.Sent);
        Assert.Equal(TaskChangeKind.StatusChanged, sent.Kind);
        Assert.Equal(task.Id, sent.TaskId);
    }

    [Fact]
    public async Task Delete_NotifiesDeleted()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskForAsync(user.Id);

        var deleted = await _service.DeleteAsync(task.Id, user.Id, isPrivileged: false);

        Assert.True(deleted);
        var sent = Assert.Single(_notifier.Sent);
        Assert.Equal(TaskChangeKind.Deleted, sent.Kind);
        Assert.Equal(new int?[] { user.Id }, sent.UserIds);
    }

    [Fact]
    public async Task MissingTask_DoesNotNotify()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.UpdateStatusAsync(
            999,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            user.Id,
            isPrivileged: false);

        Assert.Equal(ServiceStatus.NotFound, result.Status);
        Assert.Empty(_notifier.Sent);
    }

    [Fact]
    public async Task ServiceWithoutANotifier_StillWorks()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var service = new TaskService(_db.Context, NullLogger<TaskService>.Instance);

        var result = await service.CreateAsync(
            new TaskCreateRequest { Title = "No notifier", Priority = TaskPriority.Low },
            user.Id,
            isPrivileged: false);

        Assert.Equal(ServiceStatus.Success, result.Status);
    }
}