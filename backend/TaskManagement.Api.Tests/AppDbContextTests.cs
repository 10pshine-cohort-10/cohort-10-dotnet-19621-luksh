using Microsoft.EntityFrameworkCore;
using TaskManagement.Api.Models;
using Xunit;

namespace TaskManagement.Api.Tests;

public class AppDbContextTests : IDisposable
{
    private readonly TestDatabase _db = new();

    public void Dispose() => _db.Dispose();

    [Fact]
    public async Task Users_WithSameEmail_ViolateUniqueIndex()
    {
        await _db.AddUserAsync("dup@example.com");
        _db.Context.Users.Add(new User { Name = "Other", Email = "dup@example.com", PasswordHash = "hash" });

        await Assert.ThrowsAsync<DbUpdateException>(() => _db.Context.SaveChangesAsync());
    }

    [Fact]
    public async Task Categories_WithSameName_ViolateUniqueIndex()
    {
        _db.Context.Categories.Add(new Category { Name = "Work" });
        await _db.Context.SaveChangesAsync();
        _db.Context.Categories.Add(new Category { Name = "Work" });

        await Assert.ThrowsAsync<DbUpdateException>(() => _db.Context.SaveChangesAsync());
    }
}