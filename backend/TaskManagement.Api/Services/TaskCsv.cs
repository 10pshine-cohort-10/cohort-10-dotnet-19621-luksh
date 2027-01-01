using System.Globalization;
using System.Text;
using TaskManagement.Api.Dtos;

namespace TaskManagement.Api.Services;

public static class TaskCsv
{
    public const int MaxRows = 500;
    public const int MaxColumns = 20;
    public const int MaxFieldLength = 4096;

    private const string ExportMarker = "[TaskManagement CSV v1]";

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
        var builder = new StringBuilder();

        builder.AppendLine(ExportMarker);
        builder.AppendLine(string.Join(',', Headers));

        foreach (var task in tasks)
        {
            var values = new[]
            {
                task.Title,
                task.Description ?? string.Empty,
                task.Status.ToString(),
                task.Priority.ToString(),
                task.DueDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? string.Empty,
                task.CategoryName ?? string.Empty,
                task.AssignedToUserName ?? string.Empty
            };

            builder.AppendLine(
                string.Join(',', values.Select(Escape)));
        }

        return Encoding.UTF8.GetPreamble()
            .Concat(Encoding.UTF8.GetBytes(builder.ToString()))
            .ToArray();
    }

    public static List<TaskImportRow> Parse(string content)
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

        var hasExportMarker = IsExportMarker(records[0].Fields);

        ValidateFieldLengths(records, hasExportMarker);

        var headerIndex = hasExportMarker ? 1 : 0;

        if (records.Count <= headerIndex)
        {
            throw new ArgumentException("CSV header is missing.");
        }

        var headers = BuildHeaders(records[headerIndex].Fields);

        return BuildRows(records, headers, headerIndex + 1, hasExportMarker);
    }

    private static bool IsExportMarker(List<string> fields)
    {
        return fields.Count == 1 &&
               string.Equals(fields[0], ExportMarker, StringComparison.Ordinal);
    }

    // An export starts with a marker line and a header line. Neither is a data row,
    // so a file with a marker may hold two more records than a file without one.
    private static int MaxRecords(List<CsvRecord> records)
    {
        return records.Count > 0 && IsExportMarker(records[0].Fields)
            ? MaxRows + 2
            : MaxRows + 1;
    }

    // A value that starts with a formula character or an apostrophe gets exactly one
    // leading apostrophe, so RestoreExportedValue can always remove exactly one.
    private static string Escape(string? value)
    {
        value ??= string.Empty;

        if (value.Length > 0 &&
            value[0] is '=' or '+' or '-' or '@' or '\t' or '\r' or '\'')
        {
            value = "'" + value;
        }

        if (value.Contains(',') ||
            value.Contains('"') ||
            value.Contains('\r') ||
            value.Contains('\n'))
        {
            value = "\"" + value.Replace("\"", "\"\"") + "\"";
        }

        return value;
    }

    private static void ValidateFieldLengths(
        List<CsvRecord> records,
        bool hasExportMarker)
    {
        foreach (var record in records)
        {
            foreach (var field in record.Fields)
            {
                var allowedLength = MaxFieldLength;

                // Escape may add one apostrophe to a value that is already at the limit.
                if (hasExportMarker &&
                    field.Length > 0 &&
                    field[0] == '\'')
                {
                    allowedLength++;
                }

                if (field.Length > allowedLength)
                {
                    throw new ArgumentException(
                        $"CSV fields cannot exceed {MaxFieldLength} characters.");
                }
            }
        }
    }

    private static List<string> BuildHeaders(List<string> fields)
    {
        if (fields.Count > MaxColumns)
        {
            throw new ArgumentException(
                $"CSV cannot contain more than {MaxColumns} columns.");
        }

        var headers = fields
            .Select(header => header.Trim())
            .ToList();

        if (headers.Any(string.IsNullOrWhiteSpace))
        {
            throw new ArgumentException("CSV contains an empty column name.");
        }

        if (headers.Distinct(StringComparer.OrdinalIgnoreCase).Count() !=
            headers.Count)
        {
            throw new ArgumentException("CSV contains duplicate column names.");
        }

        if (!headers.Contains("Title", StringComparer.OrdinalIgnoreCase))
        {
            throw new ArgumentException("CSV must contain a Title column.");
        }

        return headers;
    }

    private static List<TaskImportRow> BuildRows(
        List<CsvRecord> records,
        List<string> headers,
        int startIndex,
        bool hasExportMarker)
    {
        var rows = new List<TaskImportRow>();

        for (var i = startIndex; i < records.Count; i++)
        {
            var record = records[i];

            if (record.Fields.All(string.IsNullOrWhiteSpace))
            {
                continue;
            }

            if (rows.Count >= MaxRows)
            {
                throw new ArgumentException(
                    $"CSV cannot contain more than {MaxRows} data rows.");
            }

            var values = new Dictionary<string, string>(
                StringComparer.OrdinalIgnoreCase);

            for (var column = 0; column < headers.Count; column++)
            {
                var value = column < record.Fields.Count
                    ? record.Fields[column]
                    : string.Empty;

                if (hasExportMarker)
                {
                    value = RestoreExportedValue(value);
                }

                values[headers[column]] = value;
            }

            rows.Add(new TaskImportRow(
                record.RowNumber,
                GetValue(values, "Title"),
                GetNullableValue(values, "Description"),
                GetValue(values, "Status"),
                GetValue(values, "Priority"),
                GetValue(values, "DueDate"),
                GetValue(values, "Category")));
        }

        return rows;
    }

    // Files written by ToBytes carry the export marker. In those files every value that starts
    // with a formula character or an apostrophe got exactly one leading apostrophe from Escape,
    // so removing one gives the original value back.
    private static string RestoreExportedValue(string value)
    {
        return value.Length > 0 && value[0] == '\''
            ? value[1..]
            : value;
    }

    private static string GetValue(
        Dictionary<string, string> values,
        string key)
    {
        return values.TryGetValue(key, out var value)
            ? value
            : string.Empty;
    }

    private static string? GetNullableValue(
        Dictionary<string, string> values,
        string key)
    {
        return values.TryGetValue(key, out var value) &&
               !string.IsNullOrEmpty(value)
            ? value
            : null;
    }

    private static List<CsvRecord> ParseRecords(string content)
    {
        var parser = new CsvParserState();

        for (var i = 0; i < content.Length; i++)
        {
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
            if (current == '\r')
            {
                parser.PhysicalRowNumber++;
                parser.LastQuotedCharacterWasCarriageReturn = true;
            }
            else if (current == '\n')
            {
                if (!parser.LastQuotedCharacterWasCarriageReturn)
                {
                    parser.PhysicalRowNumber++;
                }

                parser.LastQuotedCharacterWasCarriageReturn = false;
            }
            else
            {
                parser.LastQuotedCharacterWasCarriageReturn = false;
            }

            AppendCharacter(parser, current);
            return;
        }

        parser.LastQuotedCharacterWasCarriageReturn = false;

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
        if (parser.Field.Length >= MaxFieldLength + 1)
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
        var rowNumber = parser.RecordStartRowNumber;

        parser.PhysicalRowNumber++;
        parser.RecordStartRowNumber = parser.PhysicalRowNumber;

        if (parser.Record.All(string.IsNullOrWhiteSpace))
        {
            parser.Record.Clear();
            return;
        }

        parser.Records.Add(new CsvRecord(rowNumber, parser.Record));
        parser.Record = [];

        if (parser.Records.Count > MaxRecords(parser.Records))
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

    private sealed record CsvRecord(int RowNumber, List<string> Fields);

    private sealed class CsvParserState
    {
        public List<CsvRecord> Records { get; } = [];
        public List<string> Record { get; set; } = [];
        public StringBuilder Field { get; } = new();
        public bool InQuotes { get; set; }
        public bool AfterClosingQuote { get; set; }
        public bool LastQuotedCharacterWasCarriageReturn { get; set; }
        public int PhysicalRowNumber { get; set; } = 1;
        public int RecordStartRowNumber { get; set; } = 1;
    }
}