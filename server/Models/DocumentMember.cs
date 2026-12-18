namespace Server.Models;

public class DocumentMember
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public Document? Document { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }
    public DocumentRole Role { get; set; }
    public bool IsBanned { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
