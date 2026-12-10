namespace Server.Models;

public class DocumentUpdate
{
    public long Id { get; set; }
    public int DocumentId { get; set; }
    public byte[] Data { get; set; } = Array.Empty<byte>();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
