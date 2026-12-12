using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using TaskManagement.Api.Infrastructure;
using TaskManagement.Api.Services;
using Xunit;

namespace TaskManagement.Api.Tests;

public class InfrastructureTests
{
    [Fact]
    public void TaskService_NullLogger_Throws()
    {
        using var db = new TestDatabase();

        Assert.Throws<ArgumentNullException>(() => new TaskService(db.Context, null!));
    }

    [Fact]
    public void GlobalExceptionHandler_NullLogger_Throws()
    {
        Assert.Throws<ArgumentNullException>(() => new GlobalExceptionHandler(null!));
    }

    [Fact]
    public async Task GlobalExceptionHandler_WritesProblemDetailsWithProblemJsonContentType()
    {
        var handler = new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance);
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        var handled = await handler.TryHandleAsync(
            context, new InvalidOperationException("secret detail"), CancellationToken.None);

        Assert.True(handled);
        Assert.Equal(StatusCodes.Status500InternalServerError, context.Response.StatusCode);
        Assert.StartsWith("application/problem+json", context.Response.ContentType);

        context.Response.Body.Position = 0;
        var body = await new StreamReader(context.Response.Body).ReadToEndAsync();
        Assert.Contains("An unexpected error occurred.", body);
        Assert.DoesNotContain("secret detail", body);
    }

    [Fact]
    public async Task GlobalExceptionHandler_KeepsStatusCodeOfBadHttpRequestException()
    {
        var handler = new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance);
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        var handled = await handler.TryHandleAsync(
            context,
            new BadHttpRequestException("Request body too large.", StatusCodes.Status413PayloadTooLarge),
            CancellationToken.None);

        Assert.True(handled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, context.Response.StatusCode);

        context.Response.Body.Position = 0;
        var body = await new StreamReader(context.Response.Body).ReadToEndAsync();
        Assert.Contains("\"status\":413", body);
        Assert.DoesNotContain("Request body too large.", body);
    }
}