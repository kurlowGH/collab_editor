using System.ComponentModel.DataAnnotations;

namespace Server.Dtos;

public record VersionListItem(int Id, string Label, DateTime CreatedAt, string AuthorName);

public record VersionDetails(int Id, string Label, string Title, string Content, DateTime CreatedAt, string AuthorName);

public record CreateVersionRequest([MaxLength(100)] string? Label);
