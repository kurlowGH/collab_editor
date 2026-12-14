using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Dtos;
using Server.Models;

namespace Server.Services;

public class VersionService : IVersionService
{
    private const string UnknownAuthor = "Неизвестно";

    private readonly AppDbContext _db;
    private readonly IDocumentService _documents;

    public VersionService(AppDbContext db, IDocumentService documents)
    {
        _db = db;
        _documents = documents;
    }

    public async Task<ServiceResult<List<VersionListItem>>> ListAsync(int userId, int documentId)
    {
        var role = await _documents.GetRoleAsync(userId, documentId);
        if (role == null) return ServiceResult<List<VersionListItem>>.NotFound();

        var rows = await _db.DocumentVersions
            .Where(v => v.DocumentId == documentId)
            .OrderByDescending(v => v.Id)
            .Take(100)
            .Select(v => new
            {
                v.Id,
                v.Label,
                v.CreatedAt,
                Author = v.CreatedBy == null ? null : v.CreatedBy.Name
            })
            .ToListAsync();

        var items = rows
            .Select(v => new VersionListItem(v.Id, v.Label, v.CreatedAt, v.Author ?? UnknownAuthor))
            .ToList();
        return ServiceResult<List<VersionListItem>>.Ok(items);
    }

    public async Task<ServiceResult<VersionDetails>> GetAsync(int userId, int documentId, int versionId)
    {
        var role = await _documents.GetRoleAsync(userId, documentId);
        if (role == null) return ServiceResult<VersionDetails>.NotFound();

        var row = await _db.DocumentVersions
            .Where(v => v.Id == versionId && v.DocumentId == documentId)
            .Select(v => new
            {
                v.Id,
                v.Label,
                v.Title,
                v.Content,
                v.CreatedAt,
                Author = v.CreatedBy == null ? null : v.CreatedBy.Name
            })
            .FirstOrDefaultAsync();
        if (row == null) return ServiceResult<VersionDetails>.NotFound();

        return ServiceResult<VersionDetails>.Ok(
            new VersionDetails(row.Id, row.Label, row.Title, row.Content, row.CreatedAt, row.Author ?? UnknownAuthor));
    }

    public async Task<ServiceResult<VersionListItem>> CreateAsync(int userId, int documentId, string? label)
    {
        var role = await _documents.GetRoleAsync(userId, documentId);
        if (role == null) return ServiceResult<VersionListItem>.NotFound();
        if (role < DocumentRole.Editor) return ServiceResult<VersionListItem>.Forbidden();

        var doc = await _db.Documents.FirstAsync(d => d.Id == documentId);
        var authorName = await _db.Users.Where(u => u.Id == userId).Select(u => u.Name).FirstAsync();

        var version = new DocumentVersion
        {
            DocumentId = documentId,
            Title = doc.Title,
            Content = doc.Content,
            Label = string.IsNullOrWhiteSpace(label) ? "Версия вручную" : label.Trim(),
            CreatedByUserId = userId
        };
        _db.DocumentVersions.Add(version);
        await _db.SaveChangesAsync();

        return ServiceResult<VersionListItem>.Ok(
            new VersionListItem(version.Id, version.Label, version.CreatedAt, authorName));
    }

    public async Task<ServiceResult<DocumentDetails>> RestoreAsync(int userId, int documentId, int versionId)
    {
        var role = await _documents.GetRoleAsync(userId, documentId);
        if (role == null) return ServiceResult<DocumentDetails>.NotFound();
        if (role < DocumentRole.Editor) return ServiceResult<DocumentDetails>.Forbidden();

        var version = await _db.DocumentVersions
            .FirstOrDefaultAsync(v => v.Id == versionId && v.DocumentId == documentId);
        if (version == null) return ServiceResult<DocumentDetails>.NotFound();

        var doc = await _db.Documents.FirstAsync(d => d.Id == documentId);

        await using var transaction = await _db.Database.BeginTransactionAsync();

        if (doc.Content != version.Content && !string.IsNullOrWhiteSpace(doc.Content))
        {
            _db.DocumentVersions.Add(new DocumentVersion
            {
                DocumentId = documentId,
                Title = doc.Title,
                Content = doc.Content,
                Label = "Перед восстановлением",
                CreatedByUserId = userId
            });
        }

        doc.Content = version.Content;
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await _db.DocumentUpdates
            .Where(u => u.DocumentId == documentId)
            .ExecuteDeleteAsync();

        await transaction.CommitAsync();

        return ServiceResult<DocumentDetails>.Ok(
            new DocumentDetails(
                doc.Id,
                doc.Title,
                doc.Content,
                doc.CreatedAt,
                doc.UpdatedAt,
                DocumentService.RoleName(role.Value)));
    }
}
