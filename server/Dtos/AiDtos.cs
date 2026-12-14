using System.ComponentModel.DataAnnotations;

namespace Server.Dtos;

public record TransformRequest(
    int DocumentId,
    [Required] string Action,
    string? Text,
    [MaxLength(1000)] string? Instruction,
    [MaxLength(50)] string? Language,
    [MaxLength(50)] string? Tone,
    string? Context);

public record TransformResponse(string Result);

public record SummaryRequest(int DocumentId);

public record SummaryResponse(string Summary, List<string> KeyPoints);
