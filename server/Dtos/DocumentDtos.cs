using System.ComponentModel.DataAnnotations;

namespace Server.Dtos;

public record CreateDocumentRequest([MaxLength(200)] string? Title);

public record RenameDocumentRequest([Required, MaxLength(200)] string Title);

public record UpdateContentRequest(string Content);

public record DocumentListItem(int Id, string Title, DateTime CreatedAt, DateTime UpdatedAt, string Role, string OwnerName);

public record DocumentDetails(int Id, string Title, string Content, DateTime CreatedAt, DateTime UpdatedAt, string Role);

public record MemberDto(int UserId, string Name, string Email, string Role, bool IsBanned);

public record AddMemberRequest([Required, EmailAddress] string Email, [Required] string Role);

public record UpdateMemberRequest([Required] string Role);
