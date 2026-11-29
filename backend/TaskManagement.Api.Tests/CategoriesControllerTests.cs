using Microsoft.AspNetCore.Mvc;
using TaskManagement.Api.Controllers;
using TaskManagement.Api.Dtos;
using Xunit;

namespace TaskManagement.Api.Tests;

public class CategoriesControllerTests
{
    [Fact]
    public async Task Create_DuplicateName_ReturnsConflict()
    {
        using var db = new TestDatabase();
        var controller = new CategoriesController(db.Context);

        var first = await controller.Create(new CategoryRequest { Name = "Work" });
        var second = await controller.Create(new CategoryRequest { Name = " Work " });

        Assert.IsType<ObjectResult>(first);
        Assert.IsType<ConflictObjectResult>(second);
    }
}