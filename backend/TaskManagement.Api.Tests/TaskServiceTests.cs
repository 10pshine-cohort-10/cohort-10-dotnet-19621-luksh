using Microsoft.Extensions.Logging.Abstractions;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Models;
using TaskManagement.Api.Services;
using Xunit;

namespace TaskManagement.Api.Tests;

public class TaskServiceTests : IDisposable
{
    private readonly TestDatabase _db = new();
    private readonly TaskService _service;

    public TaskServiceTests()
    {
        _service = new TaskService(_db.Context, NullLogger<TaskService>.Instance);
    }

    public void Dispose() => _db.Dispose();

    private async Task<TaskResponse> CreateTaskAsync(
        int userId,
        string title = "Task",
        TaskPriority priority = TaskPriority.Medium,
        string? description = null)
    {
        var result = await _service.CreateAsync(
            new TaskCreateRequest
            {
                Title = title,
                Priority = priority,
                Description = description
            },
            userId,
            isPrivileged: false);

        return result.Value!;
    }

    private async Task<Category> AddCategoryAsync(string name = "Work")
    {
        var category = new Category { Name = name };
        _db.Context.Categories.Add(category);
        await _db.Context.SaveChangesAsync();
        return category;
    }

    private static TaskUpdateRequest UpdateTo(TaskResponse task, TaskItemStatus status) =>
        new() { Title = task.Title, Status = status, Priority = task.Priority };

    // Constructor tests

    [Fact]
    public void Constructor_NullContext_ThrowsArgumentNullException()
    {
        Assert.Throws<ArgumentNullException>(
            () => new TaskService(null!, NullLogger<TaskService>.Instance));
    }

    [Fact]
    public void Constructor_NullLogger_ThrowsArgumentNullException()
    {
        Assert.Throws<ArgumentNullException>(
            () => new TaskService(_db.Context, null!));
    }

    // Create tests

    [Fact]
    public async Task Create_RegularUser_AssignsTaskToSelfEvenIfAnotherUserIsRequested()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Task", AssignedToUserId = other.Id },
            user.Id, isPrivileged: false);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal(user.Id, result.Value!.AssignedToUserId);
    }

    [Fact]
    public async Task Create_Admin_CanAssignTaskToAnotherUser()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Task", AssignedToUserId = user.Id },
            admin.Id, isPrivileged: true);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal(user.Id, result.Value!.AssignedToUserId);
    }

    [Fact]
    public async Task Create_AdminWithoutAssignee_AssignsTaskToAdmin()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Task" },
            admin.Id, isPrivileged: true);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal(admin.Id, result.Value!.AssignedToUserId);
    }

    [Fact]
    public async Task Create_UnknownCategory_ReturnsInvalid()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Task", CategoryId = 999 },
            admin.Id, isPrivileged: true);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
    }

    [Fact]
    public async Task Create_UnknownAssignedUser_ReturnsInvalid()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Task", AssignedToUserId = 999 },
            admin.Id, isPrivileged: true);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
        Assert.Contains("Assigned user", result.Error);
    }

    [Fact]
    public async Task Create_UndefinedPriority_ReturnsInvalid()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.CreateAsync(
            new TaskCreateRequest { Title = "Task", Priority = (TaskPriority)999 },
            user.Id, isPrivileged: false);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
    }

    [Fact]
    public async Task Create_ValidCategory_TrimsFieldsAndReturnsCategoryDetails()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var category = await AddCategoryAsync("Work");

        var result = await _service.CreateAsync(
            new TaskCreateRequest
            {
                Title = "  Prepare report  ",
                Description = "  Monthly report  ",
                CategoryId = category.Id,
                DueDate = new DateTime(2026, 12, 25),
                Priority = TaskPriority.High
            },
            user.Id, isPrivileged: false);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal("Prepare report", result.Value!.Title);
        Assert.Equal("Monthly report", result.Value.Description);
        Assert.Equal(category.Id, result.Value.CategoryId);
        Assert.Equal("Work", result.Value.CategoryName);
        Assert.Equal("user@example.com", result.Value.AssignedToUserName);
        Assert.Equal(TaskPriority.High, result.Value.Priority);
    }

    // GetTasks tests

    [Fact]
    public async Task GetTasks_RegularUserSeesOnlyOwnTasks_AdminSeesAll()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        await CreateTaskAsync(user.Id, "Mine");
        await CreateTaskAsync(other.Id, "Theirs");

        var userTasks = await _service.GetTasksAsync(user.Id, false, null, null, null);
        var adminTasks = await _service.GetTasksAsync(admin.Id, true, null, null, null);

        Assert.Single(userTasks);
        Assert.Equal("Mine", userTasks[0].Title);
        Assert.Equal(2, adminTasks.Count);
    }

    [Fact]
    public async Task GetTasks_FilterByPriority_ReturnsOnlyMatchingTasks()
    {
        var user = await _db.AddUserAsync("user@example.com");
        await CreateTaskAsync(user.Id, "Urgent", TaskPriority.High);
        await CreateTaskAsync(user.Id, "Later", TaskPriority.Low);

        var tasks = await _service.GetTasksAsync(
            user.Id, false, null, TaskPriority.High, null);

        Assert.Single(tasks);
        Assert.Equal("Urgent", tasks[0].Title);
    }

    [Fact]
    public async Task GetTasks_FilterByStatus_ReturnsOnlyMatchingTasks()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var pending = await CreateTaskAsync(user.Id, "Pending");
        var completed = await CreateTaskAsync(user.Id, "Completed");

        await _service.UpdateStatusAsync(
            completed.Id,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            user.Id, false);

        var tasks = await _service.GetTasksAsync(
            user.Id, false, TaskItemStatus.Completed, null, null);

        Assert.Single(tasks);
        Assert.Equal("Completed", tasks[0].Title);
        Assert.NotEqual(pending.Id, tasks[0].Id);
    }

    [Fact]
    public async Task GetTasks_FilterByCategory_ReturnsOnlyMatchingTasks()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var work = await AddCategoryAsync("Work");
        var personal = await AddCategoryAsync("Personal");

        _db.Context.Tasks.AddRange(
            new TaskItem
            {
                Title = "Work task",
                CategoryId = work.Id,
                AssignedToUserId = user.Id
            },
            new TaskItem
            {
                Title = "Personal task",
                CategoryId = personal.Id,
                AssignedToUserId = user.Id
            });

        await _db.Context.SaveChangesAsync();

        var tasks = await _service.GetTasksAsync(
            user.Id, false, null, null, work.Id);

        Assert.Single(tasks);
        Assert.Equal("Work task", tasks[0].Title);
        Assert.Equal("Work", tasks[0].CategoryName);
    }

    [Fact]
    public async Task GetTasks_Search_MatchesTitleOrDescription()
    {
        var user = await _db.AddUserAsync("user@example.com");

        await CreateTaskAsync(user.Id, "Write report", description: "Monthly summary");
        await CreateTaskAsync(user.Id, "Buy groceries", description: "Quarterly numbers");
        await CreateTaskAsync(user.Id, "Clean desk", description: "Office maintenance");

        var titleMatches = await _service.GetTasksAsync(
            user.Id, false, null, null, null, "report");

        var descriptionMatches = await _service.GetTasksAsync(
            user.Id, false, null, null, null, "Quarterly");

        var noMatches = await _service.GetTasksAsync(
            user.Id, false, null, null, null, "zzz");

        Assert.Single(titleMatches);
        Assert.Equal("Write report", titleMatches[0].Title);

        Assert.Single(descriptionMatches);
        Assert.Equal("Buy groceries", descriptionMatches[0].Title);

        Assert.Empty(noMatches);
    }

    [Fact]
    public async Task GetTasks_WhitespaceSearch_ReturnsAllUserTasks()
    {
        var user = await _db.AddUserAsync("user@example.com");
        await CreateTaskAsync(user.Id, "First");
        await CreateTaskAsync(user.Id, "Second");

        var tasks = await _service.GetTasksAsync(
            user.Id, false, null, null, null, "   ");

        Assert.Equal(2, tasks.Count);
    }

    [Fact]
    public async Task GetTasks_CombinedFilters_ReturnOnlyMatchingTask()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var category = await AddCategoryAsync("Work");

        _db.Context.Tasks.AddRange(
            new TaskItem
            {
                Title = "Urgent report",
                Status = TaskItemStatus.Completed,
                Priority = TaskPriority.High,
                CategoryId = category.Id,
                AssignedToUserId = user.Id
            },
            new TaskItem
            {
                Title = "Urgent other",
                Status = TaskItemStatus.Pending,
                Priority = TaskPriority.High,
                CategoryId = category.Id,
                AssignedToUserId = user.Id
            });

        await _db.Context.SaveChangesAsync();

        var tasks = await _service.GetTasksAsync(
            user.Id,
            false,
            TaskItemStatus.Completed,
            TaskPriority.High,
            category.Id,
            "report");

        var task = Assert.Single(tasks);
        Assert.Equal("Urgent report", task.Title);
    }

    // GetById tests

    [Fact]
    public async Task GetById_OtherUsersTask_ReturnsNullForUserButAdminCanRead()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var task = await CreateTaskAsync(other.Id);

        Assert.Null(await _service.GetByIdAsync(task.Id, user.Id, isPrivileged: false));
        Assert.NotNull(await _service.GetByIdAsync(task.Id, admin.Id, isPrivileged: true));
    }

    [Fact]
    public async Task GetById_MissingTask_ReturnsNull()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.GetByIdAsync(999, user.Id, false);

        Assert.Null(result);
    }

    // Update tests

    [Fact]
    public async Task Update_OwnTask_ChangesStatus()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var result = await _service.UpdateAsync(
            task.Id, UpdateTo(task, TaskItemStatus.Completed), user.Id, isPrivileged: false);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal(TaskItemStatus.Completed, result.Value!.Status);
    }

    [Fact]
    public async Task Update_RegularUser_CannotReassignTask()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var task = await CreateTaskAsync(user.Id);
        var request = UpdateTo(task, TaskItemStatus.InProgress);
        request.AssignedToUserId = other.Id;

        var result = await _service.UpdateAsync(task.Id, request, user.Id, isPrivileged: false);

        Assert.Equal(user.Id, result.Value!.AssignedToUserId);
    }

    [Fact]
    public async Task Update_OtherUsersTask_ReturnsNotFound()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var task = await CreateTaskAsync(other.Id);

        var result = await _service.UpdateAsync(
            task.Id, UpdateTo(task, TaskItemStatus.Completed), user.Id, isPrivileged: false);

        Assert.Equal(ServiceStatus.NotFound, result.Status);
    }

    [Fact]
    public async Task Update_MissingTask_ReturnsNotFound()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.UpdateAsync(
            999,
            new TaskUpdateRequest
            {
                Title = "Missing",
                Status = TaskItemStatus.Completed,
                Priority = TaskPriority.High
            },
            user.Id, false);

        Assert.Equal(ServiceStatus.NotFound, result.Status);
    }

    [Fact]
    public async Task Update_NullRequest_ThrowsArgumentNullException()
    {
        var user = await _db.AddUserAsync("user@example.com");

        await Assert.ThrowsAsync<ArgumentNullException>(
            () => _service.UpdateAsync(1, null!, user.Id, false));
    }

    [Fact]
    public async Task Update_UndefinedStatus_ReturnsInvalid()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var result = await _service.UpdateAsync(
            task.Id, UpdateTo(task, (TaskItemStatus)999), user.Id, isPrivileged: false);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
    }

    [Fact]
    public async Task Update_UndefinedPriority_ReturnsInvalid()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var request = UpdateTo(task, TaskItemStatus.Pending);
        request.Priority = (TaskPriority)999;

        var result = await _service.UpdateAsync(task.Id, request, user.Id, false);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
    }

    [Fact]
    public async Task Update_UnknownCategory_ReturnsInvalid()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);
        var request = UpdateTo(task, TaskItemStatus.Completed);
        request.CategoryId = 999;

        var result = await _service.UpdateAsync(task.Id, request, user.Id, false);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
        Assert.Contains("Category", result.Error);
    }

    [Fact]
    public async Task Update_AdminWithUnknownAssignee_ReturnsInvalid()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var task = await CreateTaskAsync(admin.Id);
        var request = UpdateTo(task, TaskItemStatus.Completed);
        request.AssignedToUserId = 999;

        var result = await _service.UpdateAsync(task.Id, request, admin.Id, true);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
        Assert.Contains("Assigned user", result.Error);
    }

    [Fact]
    public async Task Update_AdminCanReassignTaskAndUpdateCategory()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");
        var category = await AddCategoryAsync("Work");
        var task = await CreateTaskAsync(admin.Id);

        var request = new TaskUpdateRequest
        {
            Title = "  Updated title  ",
            Description = "  Updated description  ",
            Status = TaskItemStatus.InProgress,
            Priority = TaskPriority.High,
            CategoryId = category.Id,
            AssignedToUserId = user.Id,
            DueDate = new DateTime(2026, 12, 25)
        };

        var result = await _service.UpdateAsync(task.Id, request, admin.Id, true);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal("Updated title", result.Value!.Title);
        Assert.Equal("Updated description", result.Value.Description);
        Assert.Equal(user.Id, result.Value.AssignedToUserId);
        Assert.Equal("user@example.com", result.Value.AssignedToUserName);
        Assert.Equal(category.Id, result.Value.CategoryId);
        Assert.Equal("Work", result.Value.CategoryName);
        Assert.Equal(TaskItemStatus.InProgress, result.Value.Status);
    }

    // UpdateStatus tests

    [Fact]
    public async Task UpdateStatus_ChangesOnlyTheStatus()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(
            user.Id, "Original title", TaskPriority.High, "Original description");

        var result = await _service.UpdateStatusAsync(
            task.Id,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            user.Id,
            isPrivileged: false);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal(TaskItemStatus.Completed, result.Value!.Status);
        Assert.Equal("Original title", result.Value.Title);
        Assert.Equal("Original description", result.Value.Description);
        Assert.Equal(TaskPriority.High, result.Value.Priority);
    }

    [Fact]
    public async Task UpdateStatus_OtherUsersTask_ReturnsNotFound()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var task = await CreateTaskAsync(other.Id);

        var result = await _service.UpdateStatusAsync(
            task.Id,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            user.Id,
            isPrivileged: false);

        Assert.Equal(ServiceStatus.NotFound, result.Status);
    }

    [Fact]
    public async Task UpdateStatus_UndefinedStatus_ReturnsInvalid()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var result = await _service.UpdateStatusAsync(
            task.Id,
            new TaskStatusUpdateRequest { Status = (TaskItemStatus)999 },
            user.Id,
            isPrivileged: false);

        Assert.Equal(ServiceStatus.Invalid, result.Status);
    }

    [Fact]
    public async Task UpdateStatus_NullRequest_ThrowsArgumentNullException()
    {
        var user = await _db.AddUserAsync("user@example.com");

        await Assert.ThrowsAsync<ArgumentNullException>(
            () => _service.UpdateStatusAsync(1, null!, user.Id, false));
    }

    [Fact]
    public async Task UpdateStatus_MissingTask_ReturnsNotFound()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.UpdateStatusAsync(
            999,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            user.Id, false);

        Assert.Equal(ServiceStatus.NotFound, result.Status);
    }

    [Fact]
    public async Task UpdateStatus_AdminCanUpdateAnotherUsersTask()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var result = await _service.UpdateStatusAsync(
            task.Id,
            new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed },
            admin.Id, true);

        Assert.Equal(ServiceStatus.Success, result.Status);
        Assert.Equal(TaskItemStatus.Completed, result.Value!.Status);
    }

    // Delete tests

    [Fact]
    public async Task Delete_OwnTask_RemovesIt()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var deleted = await _service.DeleteAsync(task.Id, user.Id, isPrivileged: false);

        Assert.True(deleted);
        Assert.Null(await _service.GetByIdAsync(task.Id, user.Id, isPrivileged: false));
    }

    [Fact]
    public async Task Delete_OtherUsersTask_ReturnsFalse()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var task = await CreateTaskAsync(other.Id);

        var deleted = await _service.DeleteAsync(task.Id, user.Id, isPrivileged: false);

        Assert.False(deleted);
    }

    [Fact]
    public async Task Delete_MissingTask_ReturnsFalse()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var deleted = await _service.DeleteAsync(999, user.Id, false);

        Assert.False(deleted);
    }

    [Fact]
    public async Task Delete_AdminCanDeleteAnotherUsersTask()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");
        var task = await CreateTaskAsync(user.Id);

        var deleted = await _service.DeleteAsync(task.Id, admin.Id, true);

        Assert.True(deleted);
        Assert.Null(await _service.GetByIdAsync(task.Id, admin.Id, true));
    }

    // Import tests

    private const string ImportIdempotencyKey =
        "123e4567-e89b-42d3-a456-426614174000";

    private const string ImportRequestHash =
        "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF";

    [Fact]
    public async Task Import_NullRows_ThrowsArgumentNullException()
    {
        var user = await _db.AddUserAsync("user@example.com");

        await Assert.ThrowsAsync<ArgumentNullException>(
            () => _service.ImportAsync(
                null!, user.Id, ImportIdempotencyKey, ImportRequestHash));
    }

    [Fact]
    public async Task Import_TooManyRows_ReturnsErrorWithoutImporting()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var rows = Enumerable.Range(1, TaskCsv.MaxRows + 1)
            .Select(i => new TaskImportRow(i, $"Task {i}", null, null, null, null, null))
            .ToList();

        var result = await _service.ImportAsync(
            rows, user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        var error = Assert.Single(result.Errors);
        Assert.Equal(0, error.Row);
        Assert.Contains(TaskCsv.MaxRows.ToString(), error.Message);
        Assert.Empty(_db.Context.Tasks);
    }

    [Fact]
    public async Task Import_EmptyRows_ReturnsZeroImported()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            Array.Empty<TaskImportRow>(),
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Empty(result.Errors);
        Assert.Empty(_db.Context.Tasks);
    }

    [Fact]
    public async Task Import_ValidRows_AssignsTasksToImportingUser()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var rows = new[]
        {
            new TaskImportRow(
                2, "Imported task", "Description",
                "Completed", "High", "2026-12-25", null)
        };

        var result = await _service.ImportAsync(
            rows, user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(1, result.Imported);
        Assert.Empty(result.Errors);

        var task = Assert.Single(_db.Context.Tasks);
        Assert.Equal("Imported task", task.Title);
        Assert.Equal(user.Id, task.AssignedToUserId);
        Assert.Equal(TaskItemStatus.Completed, task.Status);
        Assert.Equal(TaskPriority.High, task.Priority);
        Assert.Equal(new DateTime(2026, 12, 25), task.DueDate);
    }

    [Fact]
    public async Task Import_InvalidRowsAreSkipped_ValidRowsAreImported()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var rows = new[]
        {
            new TaskImportRow(2, "", null, null, null, null, null),
            new TaskImportRow(3, "Valid task", null, null, null, null, null)
        };

        var result = await _service.ImportAsync(
            rows, user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(1, result.Imported);
        Assert.Single(result.Errors);
        Assert.Equal(2, result.Errors[0].Row);
        Assert.Equal("Valid task", Assert.Single(_db.Context.Tasks).Title);
    }

    [Fact]
    public async Task Import_WhitespaceTitle_ReturnsRequiredError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "   ", null, null, null, null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("Title is required", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_TitleOver200Characters_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, new string('a', 201), null, null, null, null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("200 characters", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_DescriptionOver2000Characters_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", new string('a', 2001), null, null, null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("2000 characters", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_InvalidStatus_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, "Unknown", null, null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("Invalid status", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_UndefinedNumericStatus_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, "999", null, null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("Invalid status", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_InvalidPriority_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, null, "Urgent", null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("Invalid priority", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_UndefinedNumericPriority_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, null, "999", null, null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("Invalid priority", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_InvalidDueDate_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, null, null, "25-12-2026", null)],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("yyyy-MM-dd", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_UnknownCategory_ReturnsError()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, null, null, null, "Unknown")],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(0, result.Imported);
        Assert.Contains("does not exist", Assert.Single(result.Errors).Message);
    }

    [Fact]
    public async Task Import_CategoryMatchingIsCaseInsensitive()
    {
        var user = await _db.AddUserAsync("user@example.com");
        var category = await AddCategoryAsync("Work");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "Task", null, null, null, null, "  work  ")],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(1, result.Imported);
        Assert.Empty(result.Errors);
        Assert.Equal(category.Id, Assert.Single(_db.Context.Tasks).CategoryId);
    }

    [Fact]
    public async Task Import_EmptyOptionalFieldsUseDefaultValues()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var result = await _service.ImportAsync(
            [new TaskImportRow(2, "  Task  ", "  Description  ", " ", "", "", " ")],
            user.Id, ImportIdempotencyKey, ImportRequestHash);

        Assert.Equal(1, result.Imported);
        var task = Assert.Single(_db.Context.Tasks);

        Assert.Equal("Task", task.Title);
        Assert.Equal("Description", task.Description);
        Assert.Equal(TaskItemStatus.Pending, task.Status);
        Assert.Equal(TaskPriority.Medium, task.Priority);
        Assert.Null(task.DueDate);
        Assert.Null(task.CategoryId);
        Assert.Equal(user.Id, task.AssignedToUserId);
    }

    // Dashboard tests

    [Fact]
    public async Task Dashboard_EmptyDatabase_ReturnsZeroCounts()
    {
        var user = await _db.AddUserAsync("user@example.com");

        var dashboard = await _service.GetDashboardAsync(user.Id, false);

        Assert.Equal(0, dashboard.Pending);
        Assert.Equal(0, dashboard.InProgress);
        Assert.Equal(0, dashboard.Completed);
        Assert.Equal(0, dashboard.Total);
    }

    [Fact]
    public async Task Dashboard_CountsTasksByStatus()
    {
        var admin = await _db.AddUserAsync("admin@example.com", UserRole.Admin);
        var user = await _db.AddUserAsync("user@example.com");
        var other = await _db.AddUserAsync("other@example.com");
        var pending = await CreateTaskAsync(user.Id, "Pending");
        var inProgress = await CreateTaskAsync(user.Id, "In progress");
        var completed = await CreateTaskAsync(user.Id, "Completed");
        await CreateTaskAsync(other.Id, "Other user's task");

        await _service.UpdateAsync(
            inProgress.Id, UpdateTo(inProgress, TaskItemStatus.InProgress), user.Id, false);
        await _service.UpdateAsync(
            completed.Id, UpdateTo(completed, TaskItemStatus.Completed), user.Id, false);

        var userDashboard = await _service.GetDashboardAsync(user.Id, isPrivileged: false);
        var adminDashboard = await _service.GetDashboardAsync(admin.Id, isPrivileged: true);

        Assert.Equal(1, userDashboard.Pending);
        Assert.Equal(1, userDashboard.InProgress);
        Assert.Equal(1, userDashboard.Completed);
        Assert.Equal(3, userDashboard.Total);
        Assert.Equal(4, adminDashboard.Total);
        Assert.Equal(2, adminDashboard.Pending);
        Assert.NotNull(pending);
    }
}