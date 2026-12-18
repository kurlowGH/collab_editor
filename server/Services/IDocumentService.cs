using Server.Dtos;
using Server.Models;

namespace Server.Services;

public interface IDocumentService
{
    Task<DocumentRole?> GetRoleAsync(int userId, int documentId);
    Task<List<DocumentListItem>> GetAllAsync(int userId, string? search);
    Task<ServiceResult<DocumentDetails>> GetAsync(int userId, int id);
    Task<DocumentListItem> CreateAsync(int userId, string? title);
    Task<ServiceResult<DocumentListItem>> RenameAsync(int userId, int id, string title);
    Task<ServiceResult<bool>> UpdateContentAsync(int userId, int id, string content);
    Task<ServiceResult<bool>> DeleteAsync(int userId, int id);
    Task<ServiceResult<List<MemberDto>>> GetMembersAsync(int userId, int id);
    Task<ServiceResult<MemberDto>> AddMemberAsync(int userId, int id, string email, string role);
    Task<ServiceResult<MemberDto>> UpdateMemberAsync(int userId, int id, int memberUserId, string role);
    Task<ServiceResult<bool>> RemoveMemberAsync(int userId, int id, int memberUserId);
    Task<ServiceResult<MemberDto>> SetBannedAsync(int userId, int id, int memberUserId, bool banned);
}
