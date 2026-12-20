using System.Globalization;
using System.Text;
using TaskManagement.Api.Dtos;

namespace TaskManagement.Api.Services;

public static class TaskCsv
{
    public const int MaxRows = 500;

    private static readonly string[] Headers =
    [
        "Title",
        "Description",
        "Status",
        "Priority",
        "DueDate",
        "Category",
        "AssignedTo"
    ];

    public static byte[] ToBytes(IEnumerable<TaskResponse> tasks)
    {
        ArgumentNullException.ThrowIfNull(tasks);

        var csv = new StringBuilder();
        csv.AppendLine(string.Join(",", Headers));

        foreach (var task in tasks)
        {
            var values = new[]
            {
                task.Title,
                task.Description ?? "",
                task.Status.ToString(),
                task.Priority.ToString(),
                task.DueDate?.ToString(
                    "yyyy-MM-dd",
                    CultureInfo.InvariantCulture) ?? "",
                task.CategoryName ?? "",
                task.AssignedToUserName ?? ""
            };

            csv.AppendLine(string.Join(",", values.Select(Escape)));
        }

        return new UTF8Encoding(true).GetBytes(csv.ToString());
    }

    public static IReadOnlyList<TaskImportRow> Parse(string content)
    {
        if (string.IsNullOrWhiteSpace(content))
        {
            throw new ArgumentException("CSV file is empty.");
        }

        content = content.TrimStart('\uFEFF');

        var records = ParseRecords(content);

        if (records.Count == 0)
        {
            throw new ArgumentException("CSV file is empty.");
        }

        var headers = BuildHeaders(records[0]);

        if (!headers.TryGetValue("Title", out var titleIndex))
        {
            throw new ArgumentException("CSV must contain a Title column.");
        }

        return BuildRows(records, headers, titleIndex);
    }

    private static Dictionary<string, int> BuildHeaders(
        IReadOnlyList<string> headerRecord)
    {
        return headerRecord
            .Select((header, index) => new
            {
                Name = header.Trim(),
                Index = index
            })
            .ToDictionary(
                item => item.Name,
                item => item.Index,
                StringComparer.OrdinalIgnoreCase);
    }

    private static List<TaskImportRow> BuildRows(
        List<List<string>> records,
        Dictionary<string, int> headers,
        int titleIndex)
    {
        var rows = new List<TaskImportRow>();

        for (var i = 1; i < records.Count; i++)
        {
            var record = records[i];

            if (record.All(string.IsNullOrWhiteSpace))
            {
                continue;
            }

            if (rows.Count >= MaxRows)
            {
                throw new ArgumentException(
                    $"CSV cannot contain more than {MaxRows} data rows.");
            }

            rows.Add(CreateImportRow(record, headers, titleIndex, i + 1));
        }

        return rows;
    }

    private static TaskImportRow CreateImportRow(
        List<string> record,
        Dictionary<string, int> headers,
        int titleIndex,
        int rowNumber)
    {
        var title = titleIndex < record.Count
            ? UnescapeProtectedValue(record[titleIndex].Trim())
            : "";

        return new TaskImportRow(
            RowNumber: rowNumber,
            Title: title,
            Description: GetValue(record, headers, "Description"),
            Status: GetValue(record, headers, "Status"),
            Priority: GetValue(record, headers, "Priority"),
            DueDate: GetValue(record, headers, "DueDate"),
            Category: GetValue(record, headers, "Category"));
    }

    private static string? GetValue(
        List<string> record,
        Dictionary<string, int> headers,
        string name)
    {
        if (!headers.TryGetValue(name, out var index) ||
            index >= record.Count)
        {
            return null;
        }

        return UnescapeProtectedValue(record[index].Trim());
    }

    private static string Escape(string? value)
    {
        value ??= "";

        // Escape leading apostrophes as well as formula characters
        // so the export protection can be reversed during import.
        if (value.Length > 0 &&
            (value[0] == '\'' || IsFormulaCharacter(value[0])))
        {
            value = "'" + value;
        }

        if (value.Contains('"') ||
            value.Contains(',') ||
            value.Contains('\n') ||
            value.Contains('\r'))
        {
            value = "\"" + value.Replace("\"", "\"\"") + "\"";
        }

        return value;
    }

    private static string UnescapeProtectedValue(string value)
    {
        if (value.Length > 1 &&
            value[0] == '\'' &&
            (value[1] == '\'' || IsFormulaCharacter(value[1])))
        {
            return value[1..];
        }

        return value;
    }

    private static bool IsFormulaCharacter(char character)
    {
        return character is '=' or '+' or '-' or '@' or '\t' or '\r';
    }

    private static List<List<string>> ParseRecords(string content)
    {
        var parser = new CsvParserState();

        for (var i = 0; i < content.Length; i++)
        {
            var current = content[i];

            if (parser.InQuotes)
            {
                ProcessQuotedCharacter(content, ref i, parser);
            }
            else
            {
                ProcessUnquotedCharacter(content, ref i, parser);
            }
        }

        if (parser.InQuotes)
        {
            throw new ArgumentException(
                "CSV contains an unclosed quoted field.");
        }

        AddFinalRecord(parser);

        return parser.Records;
    }

    private static void ProcessQuotedCharacter(
        string content,
        ref int index,
        CsvParserState parser)
    {
        if (content[index] != '"')
        {
            parser.Field.Append(content[index]);
            return;
        }

        if (index + 1 < content.Length &&
            content[index + 1] == '"')
        {
            parser.Field.Append('"');
            index++;
            return;
        }

        parser.InQuotes = false;
    }

    private static void ProcessUnquotedCharacter(
        string content,
        ref int index,
        CsvParserState parser)
    {
        var current = content[index];

        if (current == '"' && parser.Field.Length == 0)
        {
            parser.InQuotes = true;
            return;
        }

        if (current == ',')
        {
            AddField(parser);
            return;
        }

        if (current is '\r' or '\n')
        {
            HandleNewLine(content, ref index, parser);
            return;
        }

        parser.Field.Append(current);
    }

    private static void HandleNewLine(
        string content,
        ref int index,
        CsvParserState parser)
    {
        if (content[index] == '\r' &&
            index + 1 < content.Length &&
            content[index + 1] == '\n')
        {
            index++;
        }

        AddField(parser);
        AddRecord(parser);
    }

    private static void AddField(CsvParserState parser)
    {
        parser.Record.Add(parser.Field.ToString());
        parser.Field.Clear();
    }

    private static void AddRecord(CsvParserState parser)
    {
        var isBlank = parser.Record.All(string.IsNullOrWhiteSpace);

        // The first record contains headers, not task data.
        if (parser.Records.Count > 0 && !isBlank)
        {
            if (parser.DataRowCount >= MaxRows)
            {
                throw new ArgumentException(
                    $"CSV cannot contain more than {MaxRows} data rows.");
            }

            parser.DataRowCount++;
        }

        // Keep blank records to preserve physical CSV row numbers.
        parser.Records.Add(parser.Record);
        parser.Record = [];
    }

    private static void AddFinalRecord(CsvParserState parser)
    {
        if (parser.Field.Length > 0 || parser.Record.Count > 0)
        {
            AddField(parser);
            AddRecord(parser);
        }
    }

    private sealed class CsvParserState
    {
        public List<List<string>> Records { get; } = [];
        public List<string> Record { get; set; } = [];
        public StringBuilder Field { get; } = new();
        public bool InQuotes { get; set; }
        public int DataRowCount { get; set; }
    }
}
