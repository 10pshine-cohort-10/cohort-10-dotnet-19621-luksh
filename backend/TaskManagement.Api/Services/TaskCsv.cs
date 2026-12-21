using System.Globalization;
using System.Text;
using TaskManagement.Api.Dtos;

namespace TaskManagement.Api.Services;

public static class TaskCsv
{
    public const int MaxRows = 500;

    private const int MaxColumns = 64;

    private const string ExportTitleHeader =
        "Title [TaskManagement CSV v1]";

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
        var exportHeaders = Headers.ToArray();
        exportHeaders[0] = ExportTitleHeader;

        csv.AppendLine(string.Join(",", exportHeaders));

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

        var records = ParseRecords(content, out var rowNumbers);

        if (records.Count == 0)
        {
            throw new ArgumentException("CSV file is empty.");
        }

        var markerIndex = records[0].FindIndex(header =>
            string.Equals(
                header.Trim(),
                ExportTitleHeader,
                StringComparison.Ordinal));

        var isApplicationExport = markerIndex >= 0;

        if (isApplicationExport)
        {
            records[0][markerIndex] = "Title";
        }

        var headers = BuildHeaders(records[0]);

        if (!headers.TryGetValue("Title", out var titleIndex))
        {
            throw new ArgumentException("CSV must contain a Title column.");
        }

        return BuildRows(
            records,
            rowNumbers,
            headers,
            titleIndex,
            isApplicationExport);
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
        List<int> rowNumbers,
        Dictionary<string, int> headers,
        int titleIndex,
        bool isApplicationExport)
    {
        var rows = new List<TaskImportRow>();

        for (var i = 1; i < records.Count; i++)
        {
            var record = records[i];

            rows.Add(CreateImportRow(
                record,
                headers,
                titleIndex,
                rowNumbers[i],
                isApplicationExport));
        }

        return rows;
    }

    private static TaskImportRow CreateImportRow(
        List<string> record,
        Dictionary<string, int> headers,
        int titleIndex,
        int rowNumber,
        bool isApplicationExport)
    {
        var title = titleIndex < record.Count
            ? record[titleIndex].Trim()
            : "";

        if (isApplicationExport)
        {
            title = UnescapeProtectedValue(title);
        }

        return new TaskImportRow(
            RowNumber: rowNumber,
            Title: title,
            Description: GetValue(
                record, headers, "Description", isApplicationExport),
            Status: GetValue(
                record, headers, "Status", isApplicationExport),
            Priority: GetValue(
                record, headers, "Priority", isApplicationExport),
            DueDate: GetValue(
                record, headers, "DueDate", isApplicationExport),
            Category: GetValue(
                record, headers, "Category", isApplicationExport));
    }

    private static string? GetValue(
        List<string> record,
        Dictionary<string, int> headers,
        string name,
        bool isApplicationExport)
    {
        if (!headers.TryGetValue(name, out var index) ||
            index >= record.Count)
        {
            return null;
        }

        var value = record[index].Trim();

        return isApplicationExport
            ? UnescapeProtectedValue(value)
            : value;
    }

    private static string Escape(string? value)
    {
        value ??= "";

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

    private static List<List<string>> ParseRecords(
        string content,
        out List<int> rowNumbers)
    {
        var parser = new CsvParserState();

        for (var i = 0; i < content.Length; i++)
        {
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

        rowNumbers = parser.RowNumbers;
        return parser.Records;
    }

    private static void ProcessQuotedCharacter(
        string content,
        ref int index,
        CsvParserState parser)
    {
        var current = content[index];

        if (current is '\r' or '\n')
        {
            parser.Field.Append(current);

            if (current == '\r' &&
                index + 1 < content.Length &&
                content[index + 1] == '\n')
            {
                parser.Field.Append('\n');
                index++;
            }

            parser.PhysicalLineNumber++;
            return;
        }

        if (current != '"')
        {
            parser.Field.Append(current);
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
        parser.QuoteClosed = true;
    }

    private static void ProcessUnquotedCharacter(
        string content,
        ref int index,
        CsvParserState parser)
    {
        var current = content[index];

        if (parser.QuoteClosed &&
            current is not (',' or '\r' or '\n'))
        {
            throw new ArgumentException(
                $"CSV row {parser.RecordStartLine} contains characters " +
                "after a closing quote.");
        }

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

        parser.PhysicalLineNumber++;
        parser.RecordStartLine = parser.PhysicalLineNumber;
    }

    private static void AddField(CsvParserState parser)
    {
        if (parser.Record.Count >= MaxColumns)
        {
            throw new ArgumentException(
                $"CSV row {parser.RecordStartLine} contains too many columns. " +
                $"Maximum allowed is {MaxColumns}.");
        }

        parser.Record.Add(parser.Field.ToString());
        parser.Field.Clear();
        parser.QuoteClosed = false;
    }

    private static void AddRecord(CsvParserState parser)
    {
        var isBlank = parser.Record.All(string.IsNullOrWhiteSpace);
        var isHeader = parser.Records.Count == 0;

        if (isHeader || !isBlank)
        {
            if (!isHeader)
            {
                if (parser.DataRowCount >= MaxRows)
                {
                    throw new ArgumentException(
                        $"CSV cannot contain more than {MaxRows} data rows.");
                }

                parser.DataRowCount++;
            }

            parser.Records.Add(parser.Record);
            parser.RowNumbers.Add(parser.RecordStartLine);
        }

        // Discard blank records to avoid unnecessary memory usage.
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
        public List<int> RowNumbers { get; } = [];
        public List<string> Record { get; set; } = [];
        public StringBuilder Field { get; } = new();
        public bool InQuotes { get; set; }
        public bool QuoteClosed { get; set; }
        public int DataRowCount { get; set; }
        public int PhysicalLineNumber { get; set; } = 1;
        public int RecordStartLine { get; set; } = 1;
    }
}
