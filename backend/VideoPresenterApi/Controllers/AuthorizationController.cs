using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VideoPresenterApi.Contracts;
using VideoPresenterApi.Data;
using VideoPresenterApi.Services;

namespace VideoPresenterApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthorizationController(
    IUserAuthorizationService authorizationService,
    IJwtTokenService jwtTokenService) : ControllerBase
{
    [HttpGet("has-any-users", Name = "HasAnyUsers")]
    [ProducesResponseType(typeof(bool), StatusCodes.Status200OK)]
    public async Task<ActionResult<bool>> HasAnyUsers(CancellationToken cancellationToken)
    {
        var hasAnyUsers = await authorizationService.HasAnyUsersAsync(cancellationToken);
        return Ok(hasAnyUsers);
    }

    [HttpPost("register-user", Name = "RegisterUser")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> RegisterUser(
        RegisterUserRequest request,
        CancellationToken cancellationToken)
    {
        var user = await authorizationService.RegisterFirstUserAsync(
            request.Login,
            request.Password,
            cancellationToken);

        if (user is null)
        {
            return Conflict(new
            {
                error = "Konto zostało już skonfigurowane. Rejestracja pierwszego użytkownika jest wyłączona."
            });
        }

        return StatusCode(StatusCodes.Status201Created, new
        {
            user.Id,
            user.Login
        });
    }

    /// <summary>Dane i efektywne uprawnienia zalogowanego użytkownika.</summary>
    [Authorize]
    [HttpGet("me", Name = "GetCurrentUser")]
    [ProducesResponseType(typeof(UserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Me(
        IUserPermissionService permissionService,
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        if (User.FindFirstValue("token_type") != "user" ||
            !Guid.TryParse(User.FindFirstValue("sub"), out var userId))
        {
            return Forbid();
        }

        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userId, cancellationToken);
        var permissions = await permissionService.GetEffectiveAsync(userId, cancellationToken);
        if (user is null || permissions is null)
        {
            return Unauthorized();
        }

        return Ok(new UserResponse(
            user.Id,
            user.Login,
            user.IsRoot,
            user.TemporaryPassword,
            permissions.Select(p => p.ToString()).OrderBy(p => p).ToList()));
    }

    /// <summary>Zmiana własnego hasła; wymaga starego hasła. Zdejmuje flagę hasła tymczasowego.</summary>
    [Authorize]
    [HttpPost("change-password", Name = "ChangePassword")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePassword(
        ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        if (User.FindFirstValue("token_type") != "user" ||
            !Guid.TryParse(User.FindFirstValue("sub"), out var userId))
        {
            return Forbid();
        }

        if (request.OldPassword == request.NewPassword)
        {
            return BadRequest(new { error = "Nowe hasło musi różnić się od starego." });
        }

        var changed = await authorizationService.ChangePasswordAsync(
            userId, request.OldPassword, request.NewPassword, cancellationToken);
        return changed ? NoContent() : Unauthorized(new { error = "Nieprawidłowe stare hasło." });
    }

    [HttpPost("login", Name = "Login")]
    [ProducesResponseType(typeof(UserLoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<UserLoginResponse>> Login(
        LoginRequest request,
        CancellationToken cancellationToken)
    {
        var user = await authorizationService.AuthenticateAsync(
            request.Login,
            request.Password,
            cancellationToken);

        if (user is null)
        {
            return Unauthorized(new { error = "Nieprawidłowy login lub hasło." });
        }

        var token = jwtTokenService.CreateAccessToken(user);
        return Ok(new UserLoginResponse(token.AccessToken, token.TokenType, token.ExpiresAt, user.TemporaryPassword));
    }
}
