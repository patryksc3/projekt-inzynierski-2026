using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VideoPresenterApi.Contracts;
using VideoPresenterApi.Security;
using VideoPresenterApi.Services;

namespace VideoPresenterApi.Controllers;

/// <summary>Zarządzanie użytkownikami i ich uprawnieniami – wyłącznie root.</summary>
[ApiController]
[Route("api/users")]
[Authorize]
[RequireRoot]
public sealed class UsersController(IUsersService service) : ControllerBase
{
    [HttpGet(Name = "GetAllUsers")]
    [ProducesResponseType(typeof(IEnumerable<UserResponse>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(CancellationToken ct) =>
        Ok(await service.GetAllAsync(ct));

    [HttpGet("{id:guid}", Name = "GetUser")]
    [ProducesResponseType(typeof(UserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var user = await service.GetAsync(id, ct);
        return user is null ? NotFound() : Ok(user);
    }

    [HttpPost(Name = "CreateUser")]
    [ProducesResponseType(typeof(CreatedUserResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(CreateUserRequest request, CancellationToken ct)
    {
        var result = await service.CreateAsync(request.Login, request.Permissions, ct);
        return result.Status == ServiceStatus.Ok
            ? CreatedAtRoute("GetUser", new { id = result.Value!.User.Id }, result.Value)
            : Error(result.Status, result.Message);
    }

    [HttpPut("{id:guid}/permissions", Name = "SetUserPermissions")]
    [ProducesResponseType(typeof(UserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetPermissions(Guid id, SetPermissionsRequest request, CancellationToken ct)
    {
        var result = await service.SetPermissionsAsync(id, request.Permissions, ct);
        return result.Status == ServiceStatus.Ok ? Ok(result.Value) : Error(result.Status, result.Message);
    }

    /// <summary>Generuje nowe hasło tymczasowe dla pracownika. Nie dotyczy konta root.</summary>
    [HttpPost("{id:guid}/reset-password", Name = "ResetUserPassword")]
    [ProducesResponseType(typeof(ResetPasswordResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ResetPassword(Guid id, CancellationToken ct)
    {
        var result = await service.ResetPasswordAsync(id, ct);
        return result.Status == ServiceStatus.Ok
            ? Ok(new ResetPasswordResponse(result.Value!))
            : Error(result.Status, result.Message);
    }

    [HttpDelete("{id:guid}", Name = "DeleteUser")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await service.DeleteAsync(id, ct);
        return result.Status == ServiceStatus.Ok ? NoContent() : Error(result.Status, result.Message);
    }

    private IActionResult Error(ServiceStatus status, string? message) => status switch
    {
        ServiceStatus.NotFound => NotFound(),
        ServiceStatus.Conflict => Conflict(new { error = message }),
        _ => BadRequest(new { error = message })
    };
}