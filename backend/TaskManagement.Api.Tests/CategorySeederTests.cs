using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TaskManagement.Api.Data;
using TaskManagement.Api.Models;

namespace TaskManagement.Api.Tests;

public class CategorySeederTests : IDisposable
{
    private readonly SqliteConnection _connection = new("DataSource=:memory:");
    private readonly AppDbContext _context;

    public CategorySeederTests()
    {
        _connection.Open();

        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(_connection)
            .Options;

        _context = new AppDbContext(options);
        _context.Database.EnsureCreated();
    }

    public void Dispose()
    {
        _context.Dispose();
        _connection.Dispose();
        GC.SuppressFinalize(this);
    }

    private ServiceProvider CreateServices() =>
        new ServiceCollection().AddLogging().AddSingleton(_context).BuildServiceProvider();

    [Fact]
    public async Task SeedDefaults_EmptyTable_CreatesTheDefaults()
    {
        using var services = CreateServices();

        await CategorySeeder.SeedDefaultsAsync(services);

        var names = await _context.Categories.Select(c => c.Name).ToListAsync();
        Assert.Equal(3, names.Count);
        Assert.Contains("Work", names);
        Assert.Contains("Personal", names);
        Assert.Contains("Study", names);
    }

    [Fact]
    public async Task SeedDefaults_ExistingCategories_AreLeftAlone()
    {
        _context.Categories.Add(new Category { Name = "Custom" });
        await _context.SaveChangesAsync();
        using var services = CreateServices();

        await CategorySeeder.SeedDefaultsAsync(services);

        var category = Assert.Single(await _context.Categories.ToListAsync());
        Assert.Equal("Custom", category.Name);
    }

    [Fact]
    public async Task SeedDefaults_RunTwice_DoesNotDuplicate()
    {
        using var services = CreateServices();

        await CategorySeeder.SeedDefaultsAsync(services);
        await CategorySeeder.SeedDefaultsAsync(services);

        Assert.Equal(3, await _context.Categories.CountAsync());
    }

    [Fact]
    public async Task SeedDefaults_IgnoresEntitiesLeftTrackedByAnEarlierFailedSave()
    {
        // Unsaved entities like these would make the next save fail or write stray rows.
        _context.Categories.Add(new Category { Name = "Stale" });
        _context.Categories.Add(new Category { Name = "Stale" });
        using var services = CreateServices();

        await CategorySeeder.SeedDefaultsAsync(services);

        var names = await _context.Categories.Select(c => c.Name).ToListAsync();
        Assert.Equal(3, names.Count);
        Assert.DoesNotContain("Stale", names);
    }
}