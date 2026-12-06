using System.ComponentModel.DataAnnotations;

namespace Server.Dtos;

public record RegisterRequest(
    [Required, EmailAddress] string Email,
    [Required, MinLength(2), MaxLength(50)] string Name,
    [Required, MinLength(6)] string Password);

public record LoginRequest([Required] string Email, [Required] string Password);

public record AuthResponse(string Token, int UserId, string Name, string Email);
