
using Microsoft.Extensions.Logging.Abstractions;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Services;
using Xunit;

namespace TaskManagement.Api.Tests;

public class TaskServiceImportValidationTests : IDisposable
{
    private readonly TestDatabase _db = new();
    private readonly TaskService _service;

    public TaskServiceImportValidationTests()
    {
        _service = new TaskService(
            _db.Context,
            NullLogger<TaskService>.Instance);
    }

    public void Dispose()
    {
        _db.Dispose();
        GC.SuppressFinalize(this);
    }

    [Fact]
    public async Task Import_CommaSeparatedStatus_ReturnsErrorAndSkipsRow()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [
                new TaskImportRow(
                    2,
                    "Task",
                    null,
                    "Pending,Completed",
                    null,
                    null,
                    null)
            ],
            user.Id);

        Assert.Equal(0, result.Imported);
        Assert.Contains(
            "Invalid status",
            Assert.Single(result.Errors).Message);
        Assert.Empty(_db.Context.Tasks);
    }

    [Fact]
    public async Task Import_CommaSeparatedPriority_ReturnsErrorAndSkipsRow()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [
                new TaskImportRow(
                    2,
                    "Task",
                    null,
                    null,
                    "Low,High",
                    null,
                    null)
            ],
            user.Id);

        Assert.Equal(0, result.Imported);
        Assert.Contains(
            "Invalid priority",
            Assert.Single(result.Errors).Message);
        Assert.Empty(_db.Context.Tasks);
    }
}
