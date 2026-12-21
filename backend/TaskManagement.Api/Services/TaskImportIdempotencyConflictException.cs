
namespace TaskManagement.Api.Services;

public sealed class TaskImportIdempotencyConflictException : Exception
{
    public TaskImportIdempotencyConflictException()
        : base("This idempotency key has already been used with a different CSV file.")
    {
    }
}
