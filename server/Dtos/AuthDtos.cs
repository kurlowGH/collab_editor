using System.ComponentModel.DataAnnotations;

namespace Server.Dtos;

public record RegisterRequest(
    [Required, EmailAddress] string Email,
    [Required] string Name,
    [Required] string Password);

public record LoginRequest([Required] string Email, [Required] string Password);

public record AuthResponse(string Token, int UserId, string Name, string Email);
