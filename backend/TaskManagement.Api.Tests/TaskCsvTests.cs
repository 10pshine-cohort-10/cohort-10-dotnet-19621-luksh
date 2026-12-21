using System.Globalization;
using System.Text;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Services;

namespace TaskManagement.Api.Tests;

public class TaskCsvTests
{
    [Fact]
    public void ToBytes_ThrowsArgumentNullException_WhenTasksIsNull()
    {
        Assert.Throws<ArgumentNullException>(
            () => TaskCsv.ToBytes(null!));
    }

    [Fact]
    public void ToBytes_EscapesCommasQuotesAndNewLines()
    {
        var tasks = new[]
        {
            new TaskResponse
            {
                Title = "Task, One",
                Description = "Description with \"quotes\"\nand newline",
                Status = TaskItemStatus.Pending,
                Priority = TaskPriority.High
            }
        };

        var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes(tasks));

        Assert.Contains("\"Task, One\"", csv);
        Assert.Contains("\"Description with \"\"quotes\"\"\nand newline\"", csv);
    }

    [Theory]
    [InlineData("=1+1", "'=1+1")]
    [InlineData("+SUM(A1:A2)", "'+SUM(A1:A2)")]
    [InlineData("-10", "'-10")]
    [InlineData("@SUM(A1)", "'@SUM(A1)")]
    public void ToBytes_NeutralizesSpreadsheetFormulas(
        string title,
        string expected)
    {
        var tasks = new[]
        {
            new TaskResponse
            {
                Title = title,
                Status = TaskItemStatus.Pending,
                Priority = TaskPriority.Medium
            }
        };

        var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes(tasks));

        Assert.Contains(expected, csv);
    }

    [Theory]
    [InlineData("=1+1")]
    [InlineData("+SUM(A1:A2)")]
    [InlineData("-10")]
    [InlineData("@SUM(A1)")]
    [InlineData("'=1+1")]
    [InlineData("'Normal title")]
    public void ParseAndToBytes_PreserveFormulaRelatedTitleValues(
        string title)
    {
        var tasks = new[]
        {
            new TaskResponse
            {
                Title = title,
                Status = TaskItemStatus.Pending,
                Priority = TaskPriority.Medium
            }
        };

        var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes(tasks));
        var importedRows = TaskCsv.Parse(csv);
        var row = Assert.Single(importedRows);

        Assert.Equal(title, row.Title);
    }

    [Fact]
    public void Parse_PreservesLeadingApostrophesInExternalCsv()
    {
        var csv =
            "Title,Description,Category\n" +
            "'=1+1,'+SUM(A1:A2),'@Category";

        var result = TaskCsv.Parse(csv);
        var row = Assert.Single(result);

        Assert.Equal("'=1+1", row.Title);
        Assert.Equal("'+SUM(A1:A2)", row.Description);
        Assert.Equal("'@Category", row.Category);
    }

    [Fact]
    public void Parse_RecognizesApplicationExportMarkerAfterHeaderReordering()
    {
        var csv =
            "Description,Title [TaskManagement CSV v1],Status\n" +
            "Test description,'=1+1,Pending";

        var result = TaskCsv.Parse(csv);
        var row = Assert.Single(result);

        Assert.Equal("=1+1", row.Title);
        Assert.Equal("Test description", row.Description);
        Assert.Equal("Pending", row.Status);
    }

    [Fact]
    public void Parse_RejectsRecordsWithTooManyColumns()
    {
        var headers = string.Join(
            ",",
            Enumerable.Range(1, 65).Select(i => $"Column{i}"));

        var csv = $"Title,{headers}";

        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));

        Assert.Contains("too many columns", exception.Message);
        Assert.Contains("64", exception.Message);
    }

    [Fact]
    public void Parse_PreservesPhysicalRowNumbersAfterBlankLines()
    {
        var csv =
            "Title\n" +
            "First Task\n" +
            "\n" +
            "\n" +
            "Fifth Line Task";

        var result = TaskCsv.Parse(csv);

        Assert.Equal(2, result[0].RowNumber);
        Assert.Equal(5, result[1].RowNumber);
    }

    [Fact]
    public void Parse_PreservesPhysicalRowNumbersAfterMultilineFields()
    {
        var csv =
            "Title,Description\n" +
            "First Task,\"Line one\n" +
            "Line two\"\n" +
            "Third Task,Description";

        var result = TaskCsv.Parse(csv);

        Assert.Equal(2, result[0].RowNumber);
        Assert.Equal(4, result[1].RowNumber);
    }

    [Fact]
    public void ToBytes_UsesInvariantCultureForDueDate()
    {
        var originalCulture = CultureInfo.CurrentCulture;

        try
        {
            CultureInfo.CurrentCulture =
                CultureInfo.GetCultureInfo("th-TH");

            var tasks = new[]
            {
                new TaskResponse
                {
                    Title = "Date Test",
                    Status = TaskItemStatus.Pending,
                    Priority = TaskPriority.Medium,
                    DueDate = new DateTime(2026, 12, 25)
                }
            };

            var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes(tasks));

            Assert.Contains("2026-12-25", csv);
            Assert.DoesNotContain("2569-12-25", csv);
        }
        finally
        {
            CultureInfo.CurrentCulture = originalCulture;
        }
    }

    [Fact]
    public void Parse_HandlesBomCaseInsensitiveHeadersAndBlankLines()
    {
        var csv = "\uFEFFtitle,DESCRIPTION,status,priority\n" +
                  "Test Task,Test description,Pending,High\n" +
                  "\n";

        var result = TaskCsv.Parse(csv);

        var row = Assert.Single(result);

        Assert.Equal("Test Task", row.Title);
        Assert.Equal("Test description", row.Description);
        Assert.Equal("Pending", row.Status);
        Assert.Equal("High", row.Priority);
    }

    [Fact]
    public void Parse_ThrowsException_WhenCsvIsEmpty()
    {
        Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(""));
    }

    [Fact]
    public void Parse_ThrowsException_WhenTitleColumnIsMissing()
    {
        var csv = "Description,Status,Priority\n" +
                  "Test description,Pending,High";

        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));

        Assert.Contains("Title", exception.Message);
    }

    [Fact]
    public void Parse_ThrowsException_WhenQuotedFieldIsNotClosed()
    {
        var csv = "Title,Description\n" +
                  "Test Task,\"Unclosed description";

        Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));
    }

    [Fact]
    public void Parse_ThrowsException_WhenCharactersFollowClosingQuote()
    {
        var csv =
            "Title\n" +
            "\"Test\"x";

        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));

        Assert.Contains("row 2", exception.Message);
        Assert.Contains("closing quote", exception.Message);
    }

    [Fact]
    public void Parse_ThrowsException_WhenRowsExceedMaximumLimit()
    {
        var csv = new StringBuilder();
        csv.AppendLine("Title");

        for (var i = 1; i <= TaskCsv.MaxRows + 1; i++)
        {
            csv.AppendLine($"Task {i}");
        }

        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv.ToString()));

        Assert.Contains(
            TaskCsv.MaxRows.ToString(),
            exception.Message);
    }

    [Fact]
    public void ParseAndToBytes_PreserveTaskData()
    {
        var originalTasks = new[]
        {
            new TaskResponse
            {
                Title = "Task, One",
                Description = "Description with \"quotes\"",
                Status = TaskItemStatus.InProgress,
                Priority = TaskPriority.High,
                DueDate = new DateTime(2026, 12, 25)
            }
        };

        var csv = Encoding.UTF8.GetString(
            TaskCsv.ToBytes(originalTasks));

        var importedRows = TaskCsv.Parse(csv);
        var row = Assert.Single(importedRows);

        Assert.Equal("Task, One", row.Title);
        Assert.Equal("Description with \"quotes\"", row.Description);
        Assert.Equal("InProgress", row.Status);
        Assert.Equal("High", row.Priority);
        Assert.Equal("2026-12-25", row.DueDate);
    }
}
