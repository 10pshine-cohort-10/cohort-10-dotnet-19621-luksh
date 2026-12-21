using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Services;

namespace TaskManagement.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class TasksController : ControllerBase
{
    private const int MaxSearchLength = 100;
    private const long MaxImportBytes = 1_048_576;
    private const long MaxImportRequestBytes = MaxImportBytes + (64 * 1024);

    private readonly ITaskService _taskService;

    public TasksController(ITaskService taskService)
    {
        _taskService = taskService;
    }

    private bool IsPrivileged => User.IsInRole(nameof(UserRole.Admin));

    private bool TryGetUserId(out int userId)
    {
        return int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId);
    }

    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] TaskItemStatus? status,
        [FromQuery] TaskPriority? priority,
        [FromQuery] int? categoryId,
        [FromQuery] string? search)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        if (search?.Length > MaxSearchLength)
        {
            return BadRequest(new { message = "Search text is too long." });
        }

        var tasks = await _taskService.GetTasksAsync(
            userId, IsPrivileged, status, priority, categoryId, search);

        return Ok(tasks);
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        return Ok(await _taskService.GetDashboardAsync(userId, IsPrivileged));
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export()
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        var tasks = await _taskService.GetTasksAsync(
            userId, IsPrivileged, null, null, null);

        var csvBytes = TaskCsv.ToBytes(tasks);

        return File(csvBytes, "text/csv", "tasks.csv");
    }

    [HttpPost("import")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxImportRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxImportBytes)]
    public async Task<IActionResult> Import(
        [FromForm] IFormFile? file,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        if (string.IsNullOrWhiteSpace(idempotencyKey) ||
            !Guid.TryParseExact(idempotencyKey, "D", out _))
        {
            return BadRequest(new
            {
                message = "A valid UUID Idempotency-Key header is required."
            });
        }

        if (file is null || file.Length == 0)
        {
            return BadRequest(new { message = "Please select a CSV file." });
        }

        if (!string.Equals(
            Path.GetExtension(file.FileName),
            ".csv",
            StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Only CSV files are allowed." });
        }

        if (file.Length > MaxImportBytes)
        {
            return BadRequest(new { message = "CSV file cannot exceed 1 MB." });
        }

        try
        {
            await using var stream = new MemoryStream();
            await file.CopyToAsync(stream);

            var fileBytes = stream.ToArray();
            var requestHash = Convert.ToHexString(
                SHA256.HashData(fileBytes));

            var content = Encoding.UTF8.GetString(fileBytes);
            var rows = TaskCsv.Parse(content);

            var result = await _taskService.ImportAsync(
                rows,
                userId,
                idempotencyKey,
                requestHash);

            return Ok(result);
        }
        catch (TaskImportIdempotencyConflictException exception)
        {
            return Conflict(new { message = exception.Message });
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(TaskResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(int id)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        var task = await _taskService.GetByIdAsync(id, userId, IsPrivileged);
        return task is null ? NotFound() : Ok(task);
    }

    [HttpPost]
    public async Task<IActionResult> Create(TaskCreateRequest request)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _taskService.CreateAsync(request, userId, IsPrivileged);
        return result.Status switch
        {
            ServiceStatus.Success => CreatedAtAction(nameof(GetById), new { id = result.Value!.Id }, result.Value),
            ServiceStatus.Invalid => BadRequest(new { message = result.Error }),
            _ => NotFound()
        };
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, TaskUpdateRequest request)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _taskService.UpdateAsync(id, request, userId, IsPrivileged);
        return result.Status switch
        {
            ServiceStatus.Success => Ok(result.Value),
            ServiceStatus.Invalid => BadRequest(new { message = result.Error }),
            _ => NotFound()
        };
    }

    [HttpPatch("{id:int}/status")]
    [ProducesResponseType(typeof(TaskResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateStatus(int id, TaskStatusUpdateRequest request)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _taskService.UpdateStatusAsync(id, request, userId, IsPrivileged);
        return result.Status switch
        {
            ServiceStatus.Success => Ok(result.Value),
            ServiceStatus.Invalid => BadRequest(new { message = result.Error }),
            _ => NotFound()
        };
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized();
        }

        var deleted = await _taskService.DeleteAsync(id, userId, IsPrivileged);
        return deleted ? NoContent() : NotFound();
    }
}
