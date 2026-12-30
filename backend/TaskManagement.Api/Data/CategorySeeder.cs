using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using TaskManagement.Api.Models;

namespace TaskManagement.Api.Data;

public static class CategorySeeder
{
    private static readonly string[] DefaultCategories = ["Work", "Personal", "Study"];

    public static async Task SeedDefaultsAsync(IServiceProvider services)
    {
        var context = services.GetRequiredService<AppDbContext>();
        var logger = services.GetRequiredService<ILoggerFactory>().CreateLogger("CategorySeeder");

        if (await context.Categories.AnyAsync())
        {
            return;
        }

        context.Categories.AddRange(DefaultCategories.Select(name => new Category { Name = name }));

        try
        {
            await context.SaveChangesAsync();
            logger.LogInformation("Default categories created.");
        }
        catch (DbUpdateException)
        {
            // Another instance may have created the same categories at the same time.
            context.ChangeTracker.Clear();

            if (!await context.Categories.AnyAsync())
            {
                throw;
            }

            logger.LogInformation("Default categories were created by another instance.");
        }
    }
}