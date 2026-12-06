using Server.Dtos;

namespace Server.Services;

public interface IDocumentService
{
    Task<List<DocumentListItem>> GetAllAsync(int userId, string? search);
    Task<DocumentDetails?> GetAsync(int userId, int id);
    Task<DocumentListItem> CreateAsync(int userId, string? title);
    Task<DocumentListItem?> RenameAsync(int userId, int id, string title);
    Task<bool> UpdateContentAsync(int userId, int id, string content);
    Task<bool> DeleteAsync(int userId, int id);
}
