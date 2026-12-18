using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Dtos;
using Server.Models;
using Server.Services;

namespace Server.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly TokenService _tokens;

    public AuthController(AppDbContext db, TokenService tokens)
    {
        _db = db;
        _tokens = tokens;
    }

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        var validationError = ValidateRegistration(request);
        if (validationError != null) return BadRequest(validationError);

        var email = request.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email == email))
            return Conflict("Пользователь с такой почтой уже существует");

        var user = new User
        {
            Email = email,
            Name = request.Name.Trim(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password)
        };
        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        return new AuthResponse(_tokens.Create(user), user.Id, user.Name, user.Email);
    }

    private static string? ValidateRegistration(RegisterRequest request)
    {
        var name = request.Name.Trim();
        if (name.Length < 2 || name.Length > 50)
            return "Имя должно содержать от 2 до 50 символов";

        var email = request.Email.Trim();
        if (email.Length > 100 || !email.Contains('@') || email.StartsWith('@') || email.EndsWith('@'))
            return "Укажите корректную почту";

        var password = request.Password;
        if (password.Length < 8)
            return "Пароль должен содержать не менее 8 символов";
        if (password.Length > 64)
            return "Пароль не должен быть длиннее 64 символов";
        if (!password.All(c => c >= '!' && c <= '~'))
            return "Пароль может содержать только латинские буквы, цифры и символы без пробелов";
        if (!password.Any(c => c >= 'a' && c <= 'z'))
            return "Пароль должен содержать строчную латинскую букву";
        if (!password.Any(c => c >= 'A' && c <= 'Z'))
            return "Пароль должен содержать заглавную латинскую букву";
        if (!password.Any(c => c >= '0' && c <= '9'))
            return "Пароль должен содержать цифру";
        return null;
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email);
        if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            return Unauthorized("Неверная почта или пароль");

        return new AuthResponse(_tokens.Create(user), user.Id, user.Name, user.Email);
    }
}
