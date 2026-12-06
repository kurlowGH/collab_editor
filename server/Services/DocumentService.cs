using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Dtos;
using Server.Models;

namespace Server.Services;

public class DocumentService : IDocumentService
{
    private readonly AppDbContext _db;

    public DocumentService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<List<DocumentListItem>> GetAllAsync(int userId, string? search)
    {
        var query = _db.Documents.Where(d => d.OwnerId == userId);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(d => d.Title.ToLower().Contains(term));
        }
        return await query
            .OrderByDescending(d => d.UpdatedAt)
            .Select(d => new DocumentListItem(d.Id, d.Title, d.CreatedAt, d.UpdatedAt))
            .ToListAsync();
    }

    public async Task<DocumentDetails?> GetAsync(int userId, int id)
    {
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id && d.OwnerId == userId);
        if (doc == null) return null;
        return new DocumentDetails(doc.Id, doc.Title, doc.Content, doc.CreatedAt, doc.UpdatedAt);
    }

    public async Task<DocumentListItem> CreateAsync(int userId, string? title)
    {
        var doc = new Document { OwnerId = userId };
        if (!string.IsNullOrWhiteSpace(title)) doc.Title = title.Trim();
        _db.Documents.Add(doc);
        await _db.SaveChangesAsync();
        return new DocumentListItem(doc.Id, doc.Title, doc.CreatedAt, doc.UpdatedAt);
    }

    public async Task<DocumentListItem?> RenameAsync(int userId, int id, string title)
    {
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id && d.OwnerId == userId);
        if (doc == null) return null;
        doc.Title = title.Trim();
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return new DocumentListItem(doc.Id, doc.Title, doc.CreatedAt, doc.UpdatedAt);
    }

    public async Task<bool> UpdateContentAsync(int userId, int id, string content)
    {
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id && d.OwnerId == userId);
        if (doc == null) return false;
        doc.Content = content;
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> DeleteAsync(int userId, int id)
    {
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id && d.OwnerId == userId);
        if (doc == null) return false;
        _db.Documents.Remove(doc);
        await _db.SaveChangesAsync();
        return true;
    }
}
