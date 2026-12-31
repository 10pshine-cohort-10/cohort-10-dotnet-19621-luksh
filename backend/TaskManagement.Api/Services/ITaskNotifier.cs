namespace TaskManagement.Api.Services;

public enum TaskChangeKind
{
    Created,
    Updated,
    StatusChanged,
    Deleted
}

public record TaskChangedMessage(string Kind, int TaskId);

public interface ITaskNotifier
{
    Task TaskChangedAsync(TaskChangeKind kind, int taskId, IEnumerable<int?> assignedUserIds);
}