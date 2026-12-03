using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VideoPresenterApi.Contracts;
using VideoPresenterApi.Data;
using VideoPresenterApi.Models;
using VideoPresenterApi.Security;

namespace VideoPresenterApi.Services;

public sealed class UsersService(
    AppDbContext db,
    IPasswordHasher<User> passwordHasher) : IUsersService
{
    public async Task<List<UserResponse>> GetAllAsync(CancellationToken ct)
    {
        var users = await db.Users.AsNoTracking().OrderBy(u => u.Login).ToListAsync(ct);
        var permissions = await db.UserPermissions.AsNoTracking().ToListAsync(ct);
        return users
            .Select(u => ToResponse(u, permissions.Where(p => p.UserId == u.Id).Select(p => p.Permission)))
            .ToList();
    }

    public async Task<UserResponse?> GetAsync(Guid id, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == id, ct);
        if (user is null) return null;

        var permissions = await db.UserPermissions.AsNoTracking()
            .Where(p => p.UserId == id).Select(p => p.Permission).ToListAsync(ct);
        return ToResponse(user, permissions);
    }

    public async Task<ServiceResult<CreatedUserResponse>> CreateAsync(
        string login, IEnumerable<Permission>? permissions, CancellationToken ct)
    {
        var granted = (permissions ?? []).Distinct().ToList();
        var error = ValidatePermissions(granted);
        if (error is not null) return new(ServiceStatus.Invalid, Message: error);

        login = login.Trim();
        if (await db.Users.AnyAsync(u => u.Login == login, ct))
        {
            return new(ServiceStatus.Conflict, Message: "Użytkownik o takim loginie już istnieje.");
        }

        var temporaryPassword = PasswordGenerator.Generate();
        var user = new User { Login = login, TemporaryPassword = true };
        user.PasswordHash = passwordHasher.HashPassword(user, temporaryPassword);
        db.Users.Add(user);
        db.UserPermissions.AddRange(granted.Select(p => new UserPermission { UserId = user.Id, Permission = p }));
        await db.SaveChangesAsync(ct);

        return new(ServiceStatus.Ok, new CreatedUserResponse(ToResponse(user, granted), temporaryPassword));
    }

    public async Task<ServiceResult<UserResponse>> SetPermissionsAsync(
        Guid id, IEnumerable<Permission> permissions, CancellationToken ct)
    {
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id, ct);
        if (user is null) return new(ServiceStatus.NotFound);
        if (user.IsRoot)
        {
            return new(ServiceStatus.Invalid, Message: "Konto root ma wszystkie uprawnienia i nie można ich zmieniać.");
        }

        var granted = permissions.Distinct().ToList();
        var error = ValidatePermissions(granted);
        if (error is not null) return new(ServiceStatus.Invalid, Message: error);

        var existing = await db.UserPermissions.Where(p => p.UserId == id).ToListAsync(ct);
        db.UserPermissions.RemoveRange(existing.Where(p => !granted.Contains(p.Permission)));
        db.UserPermissions.AddRange(granted
            .Where(p => existing.All(e => e.Permission != p))
            .Select(p => new UserPermission { UserId = id, Permission = p }));
        await db.SaveChangesAsync(ct);

        return new(ServiceStatus.Ok, ToResponse(user, granted));
    }

    public async Task<ServiceResult<string>> ResetPasswordAsync(Guid id, CancellationToken ct)
    {
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id, ct);
        if (user is null) return new(ServiceStatus.NotFound);
        if (user.IsRoot)
        {
            return new(ServiceStatus.Invalid, Message: "Hasło konta root zmienia się przez endpoint zmiany hasła.");
        }

        var temporaryPassword = PasswordGenerator.Generate();
        user.PasswordHash = passwordHasher.HashPassword(user, temporaryPassword);
        user.TemporaryPassword = true;
        await db.SaveChangesAsync(ct);

        return new(ServiceStatus.Ok, temporaryPassword);
    }

    public async Task<ServiceResult<bool>> DeleteAsync(Guid id, CancellationToken ct)
    {
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id, ct);
        if (user is null) return new(ServiceStatus.NotFound);
        if (user.IsRoot) return new(ServiceStatus.Invalid, Message: "Nie można usunąć konta root.");

        if (await db.MediaItems.AnyAsync(m => m.UploadedByUserId == id, ct))
        {
            return new(ServiceStatus.Conflict, Message: "Nie można usunąć użytkownika, który dodał pliki multimedialne.");
        }

        db.Users.Remove(user);
        await db.SaveChangesAsync(ct);
        return new(ServiceStatus.Ok, true);
    }

    private static string? ValidatePermissions(List<Permission> permissions)
    {
        foreach (var permission in permissions)
        {
            if (!Enum.IsDefined(permission))
            {
                return $"Nieznane uprawnienie: {permission}.";
            }

            var missing = PermissionRules.Requires(permission).Where(r => !permissions.Contains(r)).ToList();
            if (missing.Count > 0)
            {
                return $"Uprawnienie {permission} wymaga: {string.Join(", ", missing)}.";
            }
        }

        return null;
    }

    private static UserResponse ToResponse(User user, IEnumerable<Permission> permissions) =>
        new(user.Id, user.Login, user.IsRoot, user.TemporaryPassword,
            (user.IsRoot ? Enum.GetValues<Permission>() : permissions.ToArray())
                .Select(p => p.ToString()).OrderBy(p => p).ToList());
}