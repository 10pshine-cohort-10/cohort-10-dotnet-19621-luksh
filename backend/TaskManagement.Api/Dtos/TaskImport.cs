namespace TaskManagement.Api.Dtos;

public record TaskImportRow(
    int RowNumber,
    string Title,
    string? Description,
    string? Status,
    string? Priority,
    string? DueDate,
    string? Category);

public class TaskImportError
{
    public int Row { get; set; }
    public string Message { get; set; } = string.Empty;
}

public class TaskImportResult
{
    public int Imported { get; set; }
    public List<TaskImportError> Errors { get; set; } = [];
}