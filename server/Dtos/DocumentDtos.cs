using System.ComponentModel.DataAnnotations;

namespace Server.Dtos;

public record CreateDocumentRequest([MaxLength(200)] string? Title);

public record RenameDocumentRequest([Required, MaxLength(200)] string Title);

public record UpdateContentRequest(string Content);

public record DocumentListItem(int Id, string Title, DateTime CreatedAt, DateTime UpdatedAt);

public record DocumentDetails(int Id, string Title, string Content, DateTime CreatedAt, DateTime UpdatedAt);
