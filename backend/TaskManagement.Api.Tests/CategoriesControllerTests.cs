using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using TaskManagement.Api.Controllers;
using TaskManagement.Api.Dtos;
using Xunit;

namespace TaskManagement.Api.Tests;

public class CategoriesControllerTests : IDisposable
{
    private readonly TestDatabase _db = new();
    private readonly CategoriesController _controller;

    public CategoriesControllerTests()
    {
        _controller = new CategoriesController(_db.Context);
    }

    public void Dispose() => _db.Dispose();

    [Fact]
    public async Task Create_DuplicateName_ReturnsConflict()
    {
        var first = await _controller.Create(new CategoryRequest { Name = "Work" });
        var second = await _controller.Create(new CategoryRequest { Name = " Work " });

        var created = Assert.IsType<ObjectResult>(first);
        Assert.Equal(StatusCodes.Status201Created, created.StatusCode);
        Assert.IsType<ConflictObjectResult>(second);
    }
}