
using System.Data;
using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TaskManagement.Api.Data;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Models;

namespace TaskManagement.Api.Services;

public class TaskService : ITaskService
{
    private readonly AppDbContext _context;
    private readonly ILogger<TaskService> _logger;

    public TaskService(AppDbContext context, ILogger<TaskService> logger)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(logger);

        _context = context;
        _logger = logger;
    }

    public async Task<IReadOnlyList<TaskResponse>> GetTasksAsync(
        int userId,
        bool isPrivileged,
        TaskItemStatus? status,
        TaskPriority? priority,
        int? categoryId,
        string? search = null)
    {
        IQueryable<TaskItem> query = _context.Tasks
            .AsNoTracking()
            .Include(t => t.Category)
            .Include(t => t.AssignedToUser);

        if (!isPrivileged)
            query = query.Where(t => t.AssignedToUserId == userId);

        if (status.HasValue)
            query = query.Where(t => t.Status == status.Value);

        if (priority.HasValue)
            query = query.Where(t => t.Priority == priority.Value);

        if (categoryId.HasValue)
            query = query.Where(t => t.CategoryId == categoryId.Value);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();

            query = query.Where(t =>
                t.Title.Contains(term) ||
                (t.Description != null && t.Description.Contains(term)));
        }

        var tasks = await query.OrderByDescending(t => t.CreatedAt).ToListAsync();
        return tasks.Select(ToResponse).ToList();
    }

    public async Task<TaskResponse?> GetByIdAsync(int id, int userId, bool isPrivileged)
    {
        var task = await _context.Tasks
            .AsNoTracking()
            .Include(t => t.Category)
            .Include(t => t.AssignedToUser)
            .FirstOrDefaultAsync(t => t.Id == id);

        if (task is null || !CanAccess(task, userId, isPrivileged))
            return null;

        return ToResponse(task);
    }

    public async Task<ServiceResult<TaskResponse>> CreateAsync(
        TaskCreateRequest request, int userId, bool isPrivileged)
    {
        if (!Enum.IsDefined(request.Priority))
            return ServiceResult<TaskResponse>.Invalid("Invalid priority.");

        var assignedToUserId = isPrivileged ? request.AssignedToUserId ?? userId : userId;

        var error = await ValidateReferencesAsync(request.CategoryId, assignedToUserId);
        if (error is not null)
            return ServiceResult<TaskResponse>.Invalid(error);

        var task = new TaskItem
        {
            Title = request.Title.Trim(),
            Description = request.Description?.Trim(),
            Priority = request.Priority,
            DueDate = request.DueDate,
            CategoryId = request.CategoryId,
            AssignedToUserId = assignedToUserId
        };

        _context.Tasks.Add(task);
        await _context.SaveChangesAsync();

        _logger.LogInformation("Task {TaskId} created by user {UserId}", task.Id, userId);

        var created = await GetByIdAsync(task.Id, userId, isPrivileged);
        return created is null
            ? ServiceResult<TaskResponse>.NotFound()
            : ServiceResult<TaskResponse>.Ok(created);
    }

    public async Task<ServiceResult<TaskResponse>> UpdateAsync(
        int id, TaskUpdateRequest request, int userId, bool isPrivileged)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!Enum.IsDefined(request.Status))
            return ServiceResult<TaskResponse>.Invalid("Invalid status.");

        if (!Enum.IsDefined(request.Priority))
            return ServiceResult<TaskResponse>.Invalid("Invalid priority.");

        var task = await _context.Tasks.FirstOrDefaultAsync(t => t.Id == id);
        if (task is null || !CanAccess(task, userId, isPrivileged))
        {
            _logger.LogWarning(
                "User {UserId} tried to update missing or inaccessible task {TaskId}",
                userId, id);

            return ServiceResult<TaskResponse>.NotFound();
        }

        var assignedToUserId = isPrivileged ? request.AssignedToUserId : task.AssignedToUserId;

        var error = await ValidateReferencesAsync(request.CategoryId, assignedToUserId);
        if (error is not null)
            return ServiceResult<TaskResponse>.Invalid(error);

        task.Title = request.Title.Trim();
        task.Description = request.Description?.Trim();
        task.Status = request.Status;
        task.Priority = request.Priority;
        task.DueDate = request.DueDate;
        task.CategoryId = request.CategoryId;
        task.AssignedToUserId = assignedToUserId;

        await _context.SaveChangesAsync();

        _logger.LogInformation("Task {TaskId} updated by user {UserId}", task.Id, userId);

        var updated = await GetByIdAsync(task.Id, userId, isPrivileged);
        return updated is null
            ? ServiceResult<TaskResponse>.NotFound()
            : ServiceResult<TaskResponse>.Ok(updated);
    }

    public async Task<ServiceResult<TaskResponse>> UpdateStatusAsync(
        int id, TaskStatusUpdateRequest request, int userId, bool isPrivileged)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!Enum.IsDefined(request.Status))
            return ServiceResult<TaskResponse>.Invalid("Invalid status.");

        var task = await _context.Tasks.FirstOrDefaultAsync(t => t.Id == id);
        if (task is null || !CanAccess(task, userId, isPrivileged))
        {
            _logger.LogWarning(
                "User {UserId} tried to change the status of missing or inaccessible task {TaskId}",
                userId, id);

            return ServiceResult<TaskResponse>.NotFound();
        }

        task.Status = request.Status;
        await _context.SaveChangesAsync();

        if (_logger.IsEnabled(LogLevel.Information))
        {
            _logger.LogInformation(
                "Task {TaskId} status changed to {Status} by user {UserId}",
                task.Id, task.Status, userId);
        }

        var updated = await GetByIdAsync(task.Id, userId, isPrivileged);
        return updated is null
            ? ServiceResult<TaskResponse>.NotFound()
            : ServiceResult<TaskResponse>.Ok(updated);
    }

    public async Task<bool> DeleteAsync(int id, int userId, bool isPrivileged)
    {
        var task = await _context.Tasks.FirstOrDefaultAsync(t => t.Id == id);
        if (task is null || !CanAccess(task, userId, isPrivileged))
        {
            _logger.LogWarning(
                "User {UserId} tried to delete missing or inaccessible task {TaskId}",
                userId, id);

            return false;
        }

        _context.Tasks.Remove(task);
        await _context.SaveChangesAsync();

        _logger.LogInformation("Task {TaskId} deleted by user {UserId}", id, userId);
        return true;
    }

    public async Task<TaskImportResult> ImportAsync(
        IReadOnlyList<TaskImportRow> rows,
        int userId,
        string idempotencyKey,
        string requestHash)
    {
        ArgumentNullException.ThrowIfNull(rows);
        ArgumentException.ThrowIfNullOrWhiteSpace(idempotencyKey);
        ArgumentException.ThrowIfNullOrWhiteSpace(requestHash);

        var executionStrategy = _context.Database.CreateExecutionStrategy();

        try
        {
            return await executionStrategy.ExecuteAsync(async () =>
            {
                try
                {
                    await using var transaction =
                        await _context.Database.BeginTransactionAsync(
                            IsolationLevel.ReadCommitted);

                    var existingReceipt = await _context.TaskImportReceipts
                        .AsNoTracking()
                        .FirstOrDefaultAsync(r =>
                            r.UserId == userId &&
                            r.IdempotencyKey == idempotencyKey);

                    if (existingReceipt is not null)
                    {
                        if (!string.Equals(
                            existingReceipt.RequestHash,
                            requestHash,
                            StringComparison.Ordinal))
                        {
                            throw new TaskImportIdempotencyConflictException();
                        }

                        var previousResult =
                            JsonSerializer.Deserialize<TaskImportResult>(
                                existingReceipt.ResponseJson);

                        if (previousResult is null)
                        {
                            throw new InvalidOperationException(
                                "The saved import response could not be read.");
                        }

                        await transaction.CommitAsync();
                        return previousResult;
                    }

                    var result = new TaskImportResult();

                    if (rows.Count > TaskCsv.MaxRows)
                    {
                        result.Errors.Add(new TaskImportError
                        {
                            Row = 0,
                            Message = $"Maximum {TaskCsv.MaxRows} rows are allowed."
                        });
                    }
                    else
                    {
                        var categories = await _context.Categories
                            .AsNoTracking()
                            .ToListAsync();

                        var importedTasks = new List<TaskItem>();

                        foreach (var row in rows)
                        {
                            if (TryCreateImportedTask(
                                row,
                                categories,
                                userId,
                                out var task,
                                out var error))
                            {
                                importedTasks.Add(task!);
                            }
                            else
                            {
                                result.Errors.Add(new TaskImportError
                                {
                                    Row = row.RowNumber,
                                    Message = error!
                                });
                            }
                        }

                        if (importedTasks.Count > 0)
                            _context.Tasks.AddRange(importedTasks);

                        result.Imported = importedTasks.Count;
                    }

                    var receipt = new TaskImportReceipt
                    {
                        UserId = userId,
                        IdempotencyKey = idempotencyKey,
                        RequestHash = requestHash,
                        ResponseJson = JsonSerializer.Serialize(result)
                    };

                    _context.TaskImportReceipts.Add(receipt);

                    await _context.SaveChangesAsync();
                    await transaction.CommitAsync();

                    if (_logger.IsEnabled(LogLevel.Information))
                    {
                        _logger.LogInformation(
                            "User {UserId} imported {ImportedCount} tasks with {RejectedCount} rejected rows",
                            userId,
                            result.Imported,
                            result.Errors.Count);
                    }

                    return result;
                }
                catch
                {
                    _context.ChangeTracker.Clear();
                    throw;
                }
            });
        }
        catch (DbUpdateException)
        {
            _context.ChangeTracker.Clear();

            var winningReceipt = await _context.TaskImportReceipts
                .AsNoTracking()
                .FirstOrDefaultAsync(r =>
                    r.UserId == userId &&
                    r.IdempotencyKey == idempotencyKey);

            if (winningReceipt is null)
                throw;

            if (!string.Equals(
                winningReceipt.RequestHash,
                requestHash,
                StringComparison.Ordinal))
            {
                throw new TaskImportIdempotencyConflictException();
            }

            var previousResult =
                JsonSerializer.Deserialize<TaskImportResult>(
                    winningReceipt.ResponseJson);

            return previousResult
                ?? throw new InvalidOperationException(
                    "The saved import response could not be read.");
        }
    }

    private static bool TryCreateImportedTask(
        TaskImportRow row,
        IReadOnlyList<Category> categories,
        int userId,
        out TaskItem? task,
        out string? error)
    {
        task = null;
        error = ValidateTextFields(row);

        if (error is not null)
            return false;

        error = ValidateStatus(row.Status, out var status);
        if (error is not null)
            return false;

        error = ValidatePriority(row.Priority, out var priority);
        if (error is not null)
            return false;

        error = ValidateDueDate(row.DueDate, out var dueDate);
        if (error is not null)
            return false;

        error = ValidateCategory(row.Category, categories, out var categoryId);
        if (error is not null)
            return false;

        task = new TaskItem
        {
            Title = row.Title.Trim(),
            Description = row.Description?.Trim(),
            Status = status,
            Priority = priority,
            DueDate = dueDate,
            CategoryId = categoryId,
            AssignedToUserId = userId
        };

        return true;
    }

    private static string? ValidateTextFields(TaskImportRow row)
    {
        if (string.IsNullOrWhiteSpace(row.Title))
            return "Title is required.";

        if (row.Title.Length > 200)
            return "Title cannot exceed 200 characters.";

        if (row.Description?.Length > 2000)
            return "Description cannot exceed 2000 characters.";

        return null;
    }

    private static string? ValidateStatus(string? value, out TaskItemStatus status)
    {
        status = TaskItemStatus.Pending;

        if (string.IsNullOrWhiteSpace(value))
            return null;

        if (value.Contains(',') ||
            !Enum.TryParse(value, true, out status) ||
            !Enum.IsDefined(status))
            return "Invalid status.";

        return null;
    }

    private static string? ValidatePriority(string? value, out TaskPriority priority)
    {
        priority = TaskPriority.Medium;

        if (string.IsNullOrWhiteSpace(value))
            return null;

        if (value.Contains(',') ||
            !Enum.TryParse(value, true, out priority) ||
            !Enum.IsDefined(priority))
            return "Invalid priority.";

        return null;
    }

    private static string? ValidateDueDate(string? value, out DateTime? dueDate)
    {
        dueDate = null;

        if (string.IsNullOrWhiteSpace(value))
            return null;

        if (!DateTime.TryParseExact(
            value,
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var parsedDate))
            return "DueDate must use yyyy-MM-dd format.";

        dueDate = parsedDate;
        return null;
    }

    private static string? ValidateCategory(
        string? value,
        IReadOnlyList<Category> categories,
        out int? categoryId)
    {
        categoryId = null;

        if (string.IsNullOrWhiteSpace(value))
            return null;

        var category = categories.FirstOrDefault(c =>
            string.Equals(
                c.Name,
                value.Trim(),
                StringComparison.OrdinalIgnoreCase));

        if (category is null)
            return "The specified category does not exist.";

        categoryId = category.Id;
        return null;
    }

    public async Task<DashboardResponse> GetDashboardAsync(int userId, bool isPrivileged)
    {
        IQueryable<TaskItem> query = _context.Tasks.AsNoTracking();

        if (!isPrivileged)
            query = query.Where(t => t.AssignedToUserId == userId);

        var counts = await query
            .GroupBy(t => t.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        int CountFor(TaskItemStatus status) =>
            counts.FirstOrDefault(c => c.Status == status)?.Count ?? 0;

        return new DashboardResponse
        {
            Completed = CountFor(TaskItemStatus.Completed),
            InProgress = CountFor(TaskItemStatus.InProgress),
            Pending = CountFor(TaskItemStatus.Pending),
            Total = counts.Sum(c => c.Count)
        };
    }

    private static bool CanAccess(TaskItem task, int userId, bool isPrivileged)
    {
        return isPrivileged || task.AssignedToUserId == userId;
    }

    private async Task<string?> ValidateReferencesAsync(int? categoryId, int? assignedToUserId)
    {
        if (categoryId.HasValue &&
            !await _context.Categories.AnyAsync(c => c.Id == categoryId.Value))
            return "Category does not exist.";

        if (assignedToUserId.HasValue &&
            !await _context.Users.AnyAsync(u => u.Id == assignedToUserId.Value))
            return "Assigned user does not exist.";

        return null;
    }

    private static TaskResponse ToResponse(TaskItem task)
    {
        return new TaskResponse
        {
            Id = task.Id,
            Title = task.Title,
            Description = task.Description,
            Status = task.Status,
            Priority = task.Priority,
            DueDate = task.DueDate,
            CreatedAt = task.CreatedAt,
            CategoryId = task.CategoryId,
            CategoryName = task.Category?.Name,
            AssignedToUserId = task.AssignedToUserId,
            AssignedToUserName = task.AssignedToUser?.Name
        };
    }
}
