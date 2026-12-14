namespace Server.Models;

public class Document
{
    public int Id { get; set; }
    public string Title { get; set; } = "Без названия";
    public string Content { get; set; } = "";
    public int OwnerId { get; set; }
    public User? Owner { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public List<DocumentMember> Members { get; set; } = new();
    public List<DocumentUpdate> Updates { get; set; } = new();
    public List<DocumentVersion> Versions { get; set; } = new();
}
