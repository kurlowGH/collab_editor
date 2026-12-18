using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Dtos;
using Server.Models;

namespace Server.Services;

public class DocumentService : IDocumentService
{
    private static readonly TimeSpan SnapshotInterval = TimeSpan.FromMinutes(10);
    private const int MaxVersions = 100;

    private readonly AppDbContext _db;

    public DocumentService(AppDbContext db)
    {
        _db = db;
    }

    public static string RoleName(DocumentRole role) => role switch
    {
        DocumentRole.Owner => "owner",
        DocumentRole.Editor => "editor",
        _ => "viewer"
    };

    private static DocumentRole? ParseMemberRole(string? value) => value?.Trim().ToLowerInvariant() switch
    {
        "editor" => DocumentRole.Editor,
        "viewer" => DocumentRole.Viewer,
        _ => null
    };

    public async Task<DocumentRole?> GetRoleAsync(int userId, int documentId)
    {
        var ownerId = await _db.Documents
            .Where(d => d.Id == documentId)
            .Select(d => (int?)d.OwnerId)
            .FirstOrDefaultAsync();
        if (ownerId == null) return null;
        if (ownerId == userId) return DocumentRole.Owner;

        return await _db.DocumentMembers
            .Where(m => m.DocumentId == documentId && m.UserId == userId && !m.IsBanned)
            .Select(m => (DocumentRole?)m.Role)
            .FirstOrDefaultAsync();
    }

    public async Task<List<DocumentListItem>> GetAllAsync(int userId, string? search)
    {
        var query = _db.Documents.Where(d => d.OwnerId == userId || d.Members.Any(m => m.UserId == userId && !m.IsBanned));
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(d => d.Title.ToLower().Contains(term));
        }

        var docs = await query
            .OrderByDescending(d => d.UpdatedAt)
            .Select(d => new { d.Id, d.Title, d.CreatedAt, d.UpdatedAt, d.OwnerId, OwnerName = d.Owner!.Name })
            .ToListAsync();

        var memberRoles = await _db.DocumentMembers
            .Where(m => m.UserId == userId && !m.IsBanned)
            .ToDictionaryAsync(m => m.DocumentId, m => m.Role);

        return docs
            .Select(d => new DocumentListItem(
                d.Id,
                d.Title,
                d.CreatedAt,
                d.UpdatedAt,
                RoleName(d.OwnerId == userId ? DocumentRole.Owner : memberRoles.GetValueOrDefault(d.Id)),
                d.OwnerName))
            .ToList();
    }

    public async Task<ServiceResult<DocumentDetails>> GetAsync(int userId, int id)
    {
        var role = await GetRoleAsync(userId, id);
        if (role == null) return ServiceResult<DocumentDetails>.NotFound();

        var doc = await _db.Documents.FirstAsync(d => d.Id == id);
        return ServiceResult<DocumentDetails>.Ok(
            new DocumentDetails(doc.Id, doc.Title, doc.Content, doc.CreatedAt, doc.UpdatedAt, RoleName(role.Value)));
    }

    public async Task<DocumentListItem> CreateAsync(int userId, string? title)
    {
        var doc = new Document { OwnerId = userId };
        if (!string.IsNullOrWhiteSpace(title)) doc.Title = title.Trim();
        _db.Documents.Add(doc);
        await _db.SaveChangesAsync();

        var ownerName = await _db.Users.Where(u => u.Id == userId).Select(u => u.Name).FirstAsync();
        return new DocumentListItem(doc.Id, doc.Title, doc.CreatedAt, doc.UpdatedAt, "owner", ownerName);
    }

    public async Task<ServiceResult<DocumentListItem>> RenameAsync(int userId, int id, string title)
    {
        var role = await GetRoleAsync(userId, id);
        if (role == null) return ServiceResult<DocumentListItem>.NotFound();
        if (role < DocumentRole.Editor) return ServiceResult<DocumentListItem>.Forbidden();

        var doc = await _db.Documents.Include(d => d.Owner).FirstAsync(d => d.Id == id);
        doc.Title = title.Trim();
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return ServiceResult<DocumentListItem>.Ok(
            new DocumentListItem(doc.Id, doc.Title, doc.CreatedAt, doc.UpdatedAt, RoleName(role.Value), doc.Owner!.Name));
    }

    public async Task<ServiceResult<bool>> UpdateContentAsync(int userId, int id, string content)
    {
        var role = await GetRoleAsync(userId, id);
        if (role == null) return ServiceResult<bool>.NotFound();
        if (role < DocumentRole.Editor) return ServiceResult<bool>.Forbidden();

        var doc = await _db.Documents.FirstAsync(d => d.Id == id);
        doc.Content = content;
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        await AddAutoSnapshotAsync(doc, userId);
        return ServiceResult<bool>.Ok(true);
    }

    private async Task AddAutoSnapshotAsync(Document doc, int userId)
    {
        if (string.IsNullOrWhiteSpace(doc.Content)) return;

        var last = await _db.DocumentVersions
            .Where(v => v.DocumentId == doc.Id)
            .OrderByDescending(v => v.Id)
            .Select(v => new { v.CreatedAt, v.Content })
            .FirstOrDefaultAsync();

        if (last != null && (DateTime.UtcNow - last.CreatedAt < SnapshotInterval || last.Content == doc.Content))
            return;

        _db.DocumentVersions.Add(new DocumentVersion
        {
            DocumentId = doc.Id,
            Title = doc.Title,
            Content = doc.Content,
            Label = "Автосохранение",
            CreatedByUserId = userId
        });
        await _db.SaveChangesAsync();

        var count = await _db.DocumentVersions.CountAsync(v => v.DocumentId == doc.Id);
        if (count > MaxVersions)
        {
            var cutoffId = await _db.DocumentVersions
                .Where(v => v.DocumentId == doc.Id)
                .OrderByDescending(v => v.Id)
                .Skip(MaxVersions)
                .Select(v => v.Id)
                .FirstAsync();
            await _db.DocumentVersions
                .Where(v => v.DocumentId == doc.Id && v.Id <= cutoffId)
                .ExecuteDeleteAsync();
        }
    }

    public async Task<ServiceResult<bool>> DeleteAsync(int userId, int id)
    {
        var role = await GetRoleAsync(userId, id);
        if (role == null) return ServiceResult<bool>.NotFound();
        if (role != DocumentRole.Owner) return ServiceResult<bool>.Forbidden("Удалить документ может только владелец");

        var doc = await _db.Documents.FirstAsync(d => d.Id == id);
        _db.Documents.Remove(doc);
        await _db.SaveChangesAsync();
        return ServiceResult<bool>.Ok(true);
    }

    public async Task<ServiceResult<List<MemberDto>>> GetMembersAsync(int userId, int id)
    {
        var role = await GetRoleAsync(userId, id);
        if (role == null) return ServiceResult<List<MemberDto>>.NotFound();
        if (role != DocumentRole.Owner) return ServiceResult<List<MemberDto>>.Forbidden();

        var ownerId = await _db.Documents.Where(d => d.Id == id).Select(d => d.OwnerId).FirstAsync();
        var owner = await _db.Users
            .Where(u => u.Id == ownerId)
            .Select(u => new { u.Id, u.Name, u.Email })
            .FirstAsync();

        var members = await _db.DocumentMembers
            .Where(m => m.DocumentId == id)
            .OrderBy(m => m.CreatedAt)
            .Select(m => new { m.UserId, m.User!.Name, m.User.Email, m.Role, m.IsBanned })
            .ToListAsync();

        var result = new List<MemberDto> { new(owner.Id, owner.Name, owner.Email, "owner", false) };
        result.AddRange(members.Select(m => new MemberDto(m.UserId, m.Name, m.Email, RoleName(m.Role), m.IsBanned)));
        return ServiceResult<List<MemberDto>>.Ok(result);
    }

    public async Task<ServiceResult<MemberDto>> AddMemberAsync(int userId, int id, string email, string role)
    {
        var myRole = await GetRoleAsync(userId, id);
        if (myRole == null) return ServiceResult<MemberDto>.NotFound();
        if (myRole != DocumentRole.Owner) return ServiceResult<MemberDto>.Forbidden();

        var memberRole = ParseMemberRole(role);
        if (memberRole == null) return ServiceResult<MemberDto>.Invalid("Роль должна быть editor или viewer");

        var normalized = email.Trim().ToLowerInvariant();
        var target = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
        if (target == null) return ServiceResult<MemberDto>.Invalid("Пользователь с такой почтой не найден");
        if (target.Id == userId) return ServiceResult<MemberDto>.Invalid("Вы уже владелец этого документа");

        var member = await _db.DocumentMembers.FirstOrDefaultAsync(m => m.DocumentId == id && m.UserId == target.Id);
        if (member != null && member.IsBanned)
            return ServiceResult<MemberDto>.Invalid("Пользователь заблокирован. Сначала разблокируйте его");

        if (member == null)
        {
            member = new DocumentMember { DocumentId = id, UserId = target.Id, Role = memberRole.Value };
            _db.DocumentMembers.Add(member);
        }
        else
        {
            member.Role = memberRole.Value;
        }
        await _db.SaveChangesAsync();

        return ServiceResult<MemberDto>.Ok(new MemberDto(target.Id, target.Name, target.Email, RoleName(member.Role), false));
    }

    public async Task<ServiceResult<MemberDto>> UpdateMemberAsync(int userId, int id, int memberUserId, string role)
    {
        var myRole = await GetRoleAsync(userId, id);
        if (myRole == null) return ServiceResult<MemberDto>.NotFound();
        if (myRole != DocumentRole.Owner) return ServiceResult<MemberDto>.Forbidden();

        var memberRole = ParseMemberRole(role);
        if (memberRole == null) return ServiceResult<MemberDto>.Invalid("Роль должна быть editor или viewer");

        var member = await _db.DocumentMembers
            .Include(m => m.User)
            .FirstOrDefaultAsync(m => m.DocumentId == id && m.UserId == memberUserId);
        if (member == null) return ServiceResult<MemberDto>.NotFound();
        if (member.IsBanned) return ServiceResult<MemberDto>.Invalid("Пользователь заблокирован");

        member.Role = memberRole.Value;
        await _db.SaveChangesAsync();

        return ServiceResult<MemberDto>.Ok(
            new MemberDto(member.UserId, member.User!.Name, member.User.Email, RoleName(member.Role), member.IsBanned));
    }

    public async Task<ServiceResult<bool>> RemoveMemberAsync(int userId, int id, int memberUserId)
    {
        var myRole = await GetRoleAsync(userId, id);
        if (myRole == null) return ServiceResult<bool>.NotFound();
        if (myRole != DocumentRole.Owner) return ServiceResult<bool>.Forbidden();

        var member = await _db.DocumentMembers.FirstOrDefaultAsync(m => m.DocumentId == id && m.UserId == memberUserId);
        if (member == null) return ServiceResult<bool>.NotFound();

        _db.DocumentMembers.Remove(member);
        await _db.SaveChangesAsync();
        return ServiceResult<bool>.Ok(true);
    }

    public async Task<ServiceResult<MemberDto>> SetBannedAsync(int userId, int id, int memberUserId, bool banned)
    {
        var myRole = await GetRoleAsync(userId, id);
        if (myRole == null) return ServiceResult<MemberDto>.NotFound();
        if (myRole != DocumentRole.Owner) return ServiceResult<MemberDto>.Forbidden();

        var member = await _db.DocumentMembers
            .Include(m => m.User)
            .FirstOrDefaultAsync(m => m.DocumentId == id && m.UserId == memberUserId);
        if (member == null) return ServiceResult<MemberDto>.NotFound();

        member.IsBanned = banned;
        await _db.SaveChangesAsync();

        return ServiceResult<MemberDto>.Ok(
            new MemberDto(member.UserId, member.User!.Name, member.User.Email, RoleName(member.Role), member.IsBanned));
    }
}
