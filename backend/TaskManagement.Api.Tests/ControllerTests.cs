using System.Reflection;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using TaskManagement.Api.Controllers;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Services;
using Xunit;

namespace TaskManagement.Api.Tests;

public class ControllerTests
{
    private const string ValidIdempotencyKey =
        "123e4567-e89b-42d3-a456-426614174000";

    private sealed class FakeAuthService : IAuthService
    {
        public bool RegisterResult { get; set; }
        public AuthResponse? LoginResult { get; set; }

        public Task<bool> RegisterAsync(RegisterRequest request) =>
            Task.FromResult(RegisterResult);

        public Task<AuthResponse?> LoginAsync(LoginRequest request) =>
            Task.FromResult(LoginResult);
    }

    private sealed class FakeTaskService : ITaskService
    {
        public TaskResponse? ByIdResult { get; set; }
        public IReadOnlyList<TaskImportRow>? ImportedRows { get; private set; }
        public string? ImportedIdempotencyKey { get; private set; }
        public string? ImportedRequestHash { get; private set; }

        public TaskImportResult ImportResult { get; set; } = new()
        {
            Imported = 1
        };

        public Task<IReadOnlyList<TaskResponse>> GetTasksAsync(
            int userId,
            bool isPrivileged,
            TaskItemStatus? status,
            TaskPriority? priority,
            int? categoryId,
            string? search = null) =>
            Task.FromResult<IReadOnlyList<TaskResponse>>(Array.Empty<TaskResponse>());

        public Task<TaskResponse?> GetByIdAsync(int id, int userId, bool isPrivileged) =>
            Task.FromResult(ByIdResult);

        public Task<ServiceResult<TaskResponse>> CreateAsync(
            TaskCreateRequest request, int userId, bool isPrivileged) =>
            Task.FromResult(ServiceResult<TaskResponse>.Invalid("Invalid priority."));

        public Task<ServiceResult<TaskResponse>> UpdateAsync(
            int id, TaskUpdateRequest request, int userId, bool isPrivileged) =>
            Task.FromResult(ServiceResult<TaskResponse>.NotFound());

        public Task<ServiceResult<TaskResponse>> UpdateStatusAsync(
            int id, TaskStatusUpdateRequest request, int userId, bool isPrivileged) =>
            Task.FromResult(ServiceResult<TaskResponse>.NotFound());

        public Task<bool> DeleteAsync(int id, int userId, bool isPrivileged) =>
            Task.FromResult(false);

        public Task<DashboardResponse> GetDashboardAsync(int userId, bool isPrivileged) =>
            Task.FromResult(new DashboardResponse());

        public Task<TaskImportResult> ImportAsync(
            IReadOnlyList<TaskImportRow> rows,
            int userId,
            string idempotencyKey,
            string requestHash)
        {
            ImportedRows = rows;
            ImportedIdempotencyKey = idempotencyKey;
            ImportedRequestHash = requestHash;

            return Task.FromResult(ImportResult);
        }
    }

    private static TasksController CreateTasksController(
        FakeTaskService service, params Claim[] claims)
    {
        return new TasksController(service)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(claims, "test"))
                }
            }
        };
    }

    private static FormFile CreateCsvFile(string content, string fileName = "tasks.csv")
    {
        var bytes = Encoding.UTF8.GetBytes(content);
        var stream = new MemoryStream(bytes);

        return new FormFile(stream, 0, stream.Length, "file", fileName)
        {
            Headers = new HeaderDictionary(),
            ContentType = "text/csv"
        };
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Register_ReturnsAcceptedForNewAndExistingEmails(bool created)
    {
        var controller = new AuthController(new FakeAuthService { RegisterResult = created });

        var result = await controller.Register(
            new RegisterRequest
            {
                Name = "Ali",
                Email = "ali@example.com",
                Password = "Password1!"
            });

        Assert.IsType<AcceptedResult>(result);
    }

    [Fact]
    public async Task Login_InvalidCredentials_ReturnsUnauthorized()
    {
        var controller = new AuthController(new FakeAuthService { LoginResult = null });

        var result = await controller.Login(
            new LoginRequest { Email = "ali@example.com", Password = "wrong" });

        Assert.IsType<UnauthorizedObjectResult>(result);
    }

    [Fact]
    public async Task Login_ValidCredentials_ReturnsOk()
    {
        var controller = new AuthController(
            new FakeAuthService { LoginResult = new AuthResponse { Token = "token" } });

        var result = await controller.Login(
            new LoginRequest { Email = "ali@example.com", Password = "Password1!" });

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task GetTaskById_MissingTask_ReturnsNotFound()
    {
        var controller = CreateTasksController(
            new FakeTaskService(), new Claim(ClaimTypes.NameIdentifier, "1"));

        var result = await controller.GetById(5);

        Assert.IsType<NotFoundResult>(result);
    }

    [Fact]
    public async Task GetTaskById_WithoutUserClaim_ReturnsUnauthorized()
    {
        var controller = CreateTasksController(new FakeTaskService());

        var result = await controller.GetById(5);

        Assert.IsType<UnauthorizedResult>(result);
    }

    [Fact]
    public async Task UpdateTaskStatus_MissingTask_ReturnsNotFound()
    {
        var controller = CreateTasksController(
            new FakeTaskService(), new Claim(ClaimTypes.NameIdentifier, "1"));

        var result = await controller.UpdateStatus(
            5, new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed });

        Assert.IsType<NotFoundResult>(result);
    }

    [Fact]
    public async Task UpdateTaskStatus_WithoutUserClaim_ReturnsUnauthorized()
    {
        var controller = CreateTasksController(new FakeTaskService());

        var result = await controller.UpdateStatus(
            5, new TaskStatusUpdateRequest { Status = TaskItemStatus.Completed });

        Assert.IsType<UnauthorizedResult>(result);
    }

    [Fact]
    public async Task CreateTask_InvalidRequest_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(), new Claim(ClaimTypes.NameIdentifier, "1"));

        var result = await controller.Create(new TaskCreateRequest { Title = "Task" });

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task GetAllTasks_SearchTextTooLong_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(), new Claim(ClaimTypes.NameIdentifier, "1"));

        var search = new string('a', 101);

        var result = await controller.GetAll(null, null, null, search);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ExportTasks_ReturnsCsvFile()
    {
        var controller = CreateTasksController(
            new FakeTaskService(),
            new Claim(ClaimTypes.NameIdentifier, "1"));

        var result = await controller.Export();

        var file = Assert.IsType<FileContentResult>(result);
        Assert.Equal("text/csv", file.ContentType);
        Assert.Equal("tasks.csv", file.FileDownloadName);
    }

    [Fact]
    public async Task ExportTasks_WithoutUserClaim_ReturnsUnauthorized()
    {
        var controller = CreateTasksController(new FakeTaskService());

        var result = await controller.Export();

        Assert.IsType<UnauthorizedResult>(result);
    }

    [Fact]
    public async Task ImportTasks_WithoutFile_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(),
            new Claim(ClaimTypes.NameIdentifier, "1"));

        var result = await controller.Import(null, ValidIdempotencyKey);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ImportTasks_MissingIdempotencyKey_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(),
            new Claim(ClaimTypes.NameIdentifier, "1"));

        var file = CreateCsvFile("Title\nTest task");

        var result = await controller.Import(file, null);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ImportTasks_InvalidIdempotencyKey_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(),
            new Claim(ClaimTypes.NameIdentifier, "1"));

        var file = CreateCsvFile("Title\nTest task");

        var result = await controller.Import(file, "invalid-key");

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ImportTasks_NonCsvFile_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(),
            new Claim(ClaimTypes.NameIdentifier, "1"));

        var file = CreateCsvFile("Title\nTest", "tasks.txt");

        var result = await controller.Import(file, ValidIdempotencyKey);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ImportTasks_MissingTitleColumn_ReturnsBadRequest()
    {
        var controller = CreateTasksController(
            new FakeTaskService(),
            new Claim(ClaimTypes.NameIdentifier, "1"));

        var file = CreateCsvFile("Description\nSome description");

        var result = await controller.Import(file, ValidIdempotencyKey);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ImportTasks_ValidCsv_ReturnsOkAndImportsRows()
    {
        var service = new FakeTaskService();
        var controller = CreateTasksController(
            service,
            new Claim(ClaimTypes.NameIdentifier, "1"));

        const string csv = "Title,Description\nImported task,Test description";
        var file = CreateCsvFile(csv);

        var result = await controller.Import(file, ValidIdempotencyKey);

        var response = Assert.IsType<OkObjectResult>(result);
        Assert.Same(service.ImportResult, response.Value);
        Assert.NotNull(service.ImportedRows);
        Assert.Single(service.ImportedRows);
        Assert.Equal("Imported task", service.ImportedRows[0].Title);
        Assert.Equal(ValidIdempotencyKey, service.ImportedIdempotencyKey);
        Assert.Equal(
            Convert.ToHexString(
                System.Security.Cryptography.SHA256.HashData(
                    Encoding.UTF8.GetBytes(csv))),
            service.ImportedRequestHash);
    }

    [Fact]
    public async Task ImportTasks_WithoutUserClaim_ReturnsUnauthorized()
    {
        var controller = CreateTasksController(new FakeTaskService());

        var file = CreateCsvFile("Title\nTest task");

        var result = await controller.Import(file, ValidIdempotencyKey);

        Assert.IsType<UnauthorizedResult>(result);
    }

    [Fact]
    public void AdminUsersController_RequiresAdminRole()
    {
        var attribute = typeof(AdminUsersController).GetCustomAttribute<AuthorizeAttribute>();

        Assert.NotNull(attribute);
        Assert.Equal("Admin", attribute!.Roles);
    }

    [Fact]
    public void CategoriesController_CreateRequiresAdminRole()
    {
        var method = typeof(CategoriesController).GetMethod(nameof(CategoriesController.Create));
        var attribute = method!.GetCustomAttribute<AuthorizeAttribute>();

        Assert.NotNull(attribute);
        Assert.Equal("Admin", attribute!.Roles);
    }
}
