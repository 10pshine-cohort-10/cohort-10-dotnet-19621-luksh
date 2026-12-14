using System.Text.Json.Serialization;
using TaskManagement.Api.Enums;

namespace TaskManagement.Api.Dtos;

public class TaskStatusUpdateRequest
{
    [JsonRequired]
    public TaskItemStatus Status { get; set; }
}
