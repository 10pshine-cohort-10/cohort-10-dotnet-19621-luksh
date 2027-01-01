using System.Text;
using TaskManagement.Api.Dtos;
using TaskManagement.Api.Enums;
using TaskManagement.Api.Services;

namespace TaskManagement.Api.Tests;

public class TaskCsvTests
{
    private static TaskResponse CreateTask(
        string title,
        string? description = null)
    {
        return new TaskResponse
        {
            Title = title,
            Description = description,
            Status = TaskItemStatus.InProgress,
            Priority = TaskPriority.High,
            DueDate = new DateTime(2026, 12, 25),
            CategoryName = "Work",
            AssignedToUserName = "Ali"
        };
    }

    private static string ExportCsv(int taskCount)
    {
        var tasks = Enumerable.Range(1, taskCount)
            .Select(i => CreateTask($"Task {i}"));

        return Encoding.UTF8.GetString(TaskCsv.ToBytes(tasks));
    }

    [Fact]
    public void ToBytes_EscapesCommasQuotesAndNewLines()
    {
        var tasks = new[]
        {
            CreateTask("Task, One", "Description with \"quotes\"\nand newline")
        };

        var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes(tasks));

        Assert.Contains("\"Task, One\"", csv);
        Assert.Contains("\"Description with \"\"quotes\"\"\nand newline\"", csv);
    }

    [Fact]
    public void ToBytes_IncludesUtf8Bom()
    {
        var bytes = TaskCsv.ToBytes([CreateTask("Task")]);

        Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, bytes[..3]);
    }

    [Theory]
    [InlineData("=1+1", "'=1+1")]
    [InlineData("+SUM(A1:A2)", "'+SUM(A1:A2)")]
    [InlineData("-10", "'-10")]
    [InlineData("@SUM(A1)", "'@SUM(A1)")]
    [InlineData("'Hello", "''Hello")]
    public void ToBytes_NeutralizesSpreadsheetFormulas(
        string title,
        string expected)
    {
        var csv = Encoding.UTF8.GetString(
            TaskCsv.ToBytes([CreateTask(title)]));

        Assert.Contains(expected, csv);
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
    public void Parse_AcceptsMaximumNumberOfRows()
    {
        var csv = "Title\n" +
                  string.Join('\n',
                      Enumerable.Repeat("Task", TaskCsv.MaxRows));

        var result = TaskCsv.Parse(csv);

        Assert.Equal(TaskCsv.MaxRows, result.Count);
    }

    [Fact]
    public void Parse_ThrowsException_WhenColumnsExceedMaximumLimit()
    {
        var csv = string.Join(
            ',',
            Enumerable.Repeat("Column", TaskCsv.MaxColumns + 1));

        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));

        Assert.Contains("columns", exception.Message);
    }

    [Fact]
    public void Parse_AcceptsMaximumNumberOfColumns()
    {
        var headers = Enumerable.Range(
            0,
            TaskCsv.MaxColumns).Select(i => i == 0 ? "Title" : $"Column{i}");

        var csv = string.Join(',', headers) + "\n" +
                  string.Join(',', Enumerable.Repeat("Value", TaskCsv.MaxColumns));

        var result = TaskCsv.Parse(csv);

        Assert.Single(result);
        Assert.Equal("Value", result[0].Title);
    }

    [Fact]
    public void Parse_ThrowsException_WhenFieldExceedsMaximumLength()
    {
        var csv = "Title\n" +
                  new string('a', TaskCsv.MaxFieldLength + 1);

        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));

        Assert.Contains(
            TaskCsv.MaxFieldLength.ToString(),
            exception.Message);
    }

    [Fact]
    public void Parse_AcceptsMaximumFieldLength()
    {
        var title = new string('a', TaskCsv.MaxFieldLength);
        var csv = "Title\n" + title;

        var result = TaskCsv.Parse(csv);

        Assert.Equal(title, Assert.Single(result).Title);
    }

    [Fact]
    public void Parse_HandlesEmptyQuotedFieldsAndBlankLines()
    {
        var csv = "Title,Description,Priority\n" +
                  "Task One,\"\",High\n" +
                  "\n" +
                  "Task Two,Description,Medium";

        var result = TaskCsv.Parse(csv);

        Assert.Equal(2, result.Count);
        Assert.Equal("Task One", result[0].Title);
        Assert.Null(result[0].Description);
        Assert.Equal("High", result[0].Priority);
        Assert.Equal("Task Two", result[1].Title);
    }

    [Fact]
    public void Parse_UsesPhysicalRowNumbersAfterBlankLines()
    {
        var csv = "Title\n" +
                  "Task One\n" +
                  "\n" +
                  "Task Two";

        var result = TaskCsv.Parse(csv);

        Assert.Equal(2, result.Count);
        Assert.Equal(2, result[0].RowNumber);
        Assert.Equal(4, result[1].RowNumber);
    }

    [Fact]
    public void Parse_UsesPhysicalRowNumbersAfterMultilineFields()
    {
        var csv = "Title,Description\n" +
                  "Task One,\"First line\n" +
                  "Second line\"\n" +
                  "\n" +
                  "Task Two,Description";

        var result = TaskCsv.Parse(csv);

        Assert.Equal(2, result.Count);
        Assert.Equal(2, result[0].RowNumber);
        Assert.Equal(5, result[1].RowNumber);
    }

    [Fact]
    public void Parse_ThrowsException_WhenCharactersFollowClosingQuote()
    {
        var csv = "Title,Description\nTask,\"Description\"extra";

        Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));
    }

    [Fact]
    public void Parse_ThrowsException_WhenQuoteAppearsInsideUnquotedField()
    {
        var csv = "Title\nTask\"Invalid";

        Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));
    }

    [Fact]
    public void Parse_ThrowsException_WhenHeaderContainsDuplicateColumns()
    {
        var csv = "Title,title\nTask,Another";

        Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(csv));
    }

    [Fact]
    public void ParseAndToBytes_PreserveTaskData()
    {
        var originalTasks = new[]
        {
            CreateTask("Task, One", "Description with \"quotes\"")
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
        Assert.Equal("Work", row.Category);
    }

    [Fact]
    public void ParseAndToBytes_RestoresFormulaValuesAndPreservesOriginalApostrophes()
    {
        var originalTasks = new[]
        {
            CreateTask("=1+1"),
            CreateTask("'Hello"),
            CreateTask("+SUM(A1:A2)")
        };

        var csv = Encoding.UTF8.GetString(
            TaskCsv.ToBytes(originalTasks));

        var importedRows = TaskCsv.Parse(csv);

        Assert.Equal(3, importedRows.Count);
        Assert.Equal("=1+1", importedRows[0].Title);
        Assert.Equal("'Hello", importedRows[1].Title);
        Assert.Equal("+SUM(A1:A2)", importedRows[2].Title);
    }

    // ---- NEW: export marker, round trips and field limits ----

    [Fact]
    public void Parse_AcceptsAnExportWithTheMaximumNumberOfTasks()
    {
        var result = TaskCsv.Parse(ExportCsv(TaskCsv.MaxRows));

        Assert.Equal(TaskCsv.MaxRows, result.Count);
    }

    [Fact]
    public void Parse_RejectsAnExportWithTooManyTasks()
    {
        var exception = Assert.Throws<ArgumentException>(
            () => TaskCsv.Parse(ExportCsv(TaskCsv.MaxRows + 1)));

        Assert.Contains(TaskCsv.MaxRows.ToString(), exception.Message);
    }

    [Fact]
    public void Parse_DoesNotCountTheExportMarkerOrHeaderAsRows()
    {
        var result = TaskCsv.Parse(ExportCsv(2));

        Assert.Equal(2, result.Count);
        Assert.Equal(3, result[0].RowNumber);
        Assert.Equal(4, result[1].RowNumber);
    }

    [Theory]
    [InlineData("Plain")]
    [InlineData("=SUM(A1)")]
    [InlineData("+1")]
    [InlineData("-1")]
    [InlineData("-Work")]
    [InlineData("@user")]
    [InlineData("'quoted")]
    [InlineData("''double")]
    [InlineData("'=literal")]
    public void ParseAndToBytes_RestoreEveryValueThatWasEscaped(string text)
    {
        var task = CreateTask(text, text);
        task.CategoryName = text;

        var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes([task]));

        var row = Assert.Single(TaskCsv.Parse(csv));

        Assert.Equal(text, row.Title);
        Assert.Equal(text, row.Description);
        Assert.Equal(text, row.Category);
    }

    [Theory]
    [InlineData('=')]
    [InlineData('\'')]
    public void Parse_AcceptsAnEscapedValueAtTheMaximumLength(char first)
    {
        var title = first + new string('a', TaskCsv.MaxFieldLength - 1);

        var csv = Encoding.UTF8.GetString(TaskCsv.ToBytes([CreateTask(title)]));

        var row = Assert.Single(TaskCsv.Parse(csv));

        Assert.Equal(title, row.Title);
        Assert.Equal(TaskCsv.MaxFieldLength, row.Title.Length);
    }
}