using System.Globalization;
using System.Text;
using TaskManagement.Api.Dtos;

namespace TaskManagement.Api.Services;

public static class TaskCsv
{
    public const int MaxRows = 500;
    public const int MaxColumns = 20;
    public const int MaxFieldLength = 4096;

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
                task.DueDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "",
                task.CategoryName ?? "",
                task.AssignedToUserName ?? ""
            };

            csv.AppendLine(string.Join(",", values.Select(Escape)));
        }

        var encoding = new UTF8Encoding(true);
        return [.. encoding.GetPreamble(), .. encoding.GetBytes(csv.ToString())];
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
        var headers = new Dictionary<string, int>(
            StringComparer.OrdinalIgnoreCase);

        for (var i = 0; i < headerRecord.Count; i++)
        {
            var name = headerRecord[i].Trim();

            if (!headers.TryAdd(name, i))
            {
                throw new ArgumentException(
                    $"CSV contains a duplicate column: {name}.");
            }
        }

        return headers;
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
            ? record[titleIndex].Trim()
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

        var value = record[index].Trim();
        return value.Length == 0 ? null : value;
    }

    private static string Escape(string? value)
    {
        value ??= "";

        if (value.Length > 0 &&
            value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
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
            else if (parser.AfterClosingQuote)
            {
                ProcessAfterClosingQuote(content, ref i, parser);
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
        var current = content[index];

        if (current != '"')
        {
            AppendCharacter(parser, current);
            return;
        }

        if (index + 1 < content.Length &&
            content[index + 1] == '"')
        {
            AppendCharacter(parser, '"');
            index++;
            return;
        }

        parser.InQuotes = false;
        parser.AfterClosingQuote = true;
    }

    private static void ProcessAfterClosingQuote(
        string content,
        ref int index,
        CsvParserState parser)
    {
        var current = content[index];

        if (current == ',')
        {
            AddField(parser);
            parser.AfterClosingQuote = false;
            return;
        }

        if (current is '\r' or '\n')
        {
            HandleNewLine(content, ref index, parser);
            parser.AfterClosingQuote = false;
            return;
        }

        throw new ArgumentException(
            "CSV contains unexpected characters after a closing quote.");
    }

    private static void ProcessUnquotedCharacter(
        string content,
        ref int index,
        CsvParserState parser)
    {
        var current = content[index];

        if (current == '"')
        {
            if (parser.Field.Length != 0)
            {
                throw new ArgumentException(
                    "CSV contains an unexpected quote in an unquoted field.");
            }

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

        AppendCharacter(parser, current);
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

    private static void AppendCharacter(
        CsvParserState parser,
        char character)
    {
        if (parser.Field.Length >= MaxFieldLength)
        {
            throw new ArgumentException(
                $"CSV field cannot exceed {MaxFieldLength} characters.");
        }

        parser.Field.Append(character);
    }

    private static void AddField(CsvParserState parser)
    {
        if (parser.Record.Count >= MaxColumns)
        {
            throw new ArgumentException(
                $"CSV cannot contain more than {MaxColumns} columns.");
        }

        parser.Record.Add(parser.Field.ToString());
        parser.Field.Clear();
    }

    private static void AddRecord(CsvParserState parser)
    {
        if (parser.Record.All(string.IsNullOrWhiteSpace))
        {
            parser.Record.Clear();
            return;
        }

        parser.Records.Add(parser.Record);
        parser.Record = [];

        if (parser.Records.Count > MaxRows + 1)
        {
            throw new ArgumentException(
                $"CSV cannot contain more than {MaxRows} data rows.");
        }
    }

    private static void AddFinalRecord(CsvParserState parser)
    {
        if (parser.Field.Length > 0 ||
            parser.Record.Count > 0 ||
            parser.AfterClosingQuote)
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
        public bool AfterClosingQuote { get; set; }
    }
}
