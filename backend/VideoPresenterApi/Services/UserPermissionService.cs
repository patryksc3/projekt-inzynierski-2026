using Microsoft.EntityFrameworkCore;
using VideoPresenterApi.Data;
using VideoPresenterApi.Models;

namespace VideoPresenterApi.Services;

public sealed class UserPermissionService(AppDbContext db) : IUserPermissionService
{
    public async Task<bool> HasAllAsync(Guid userId, IReadOnlyCollection<Permission> permissions, CancellationToken ct = default)
    {
        var effective = await GetEffectiveAsync(userId, ct);
        return effective is not null && permissions.All(effective.Contains);
    }

    public Task<bool> IsRootAsync(Guid userId, CancellationToken ct = default) =>
        db.Users.AnyAsync(u => u.Id == userId && u.IsRoot, ct);

    public async Task<List<Permission>?> GetEffectiveAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
        {
            return null;
        }

        if (user.IsRoot)
        {
            return Enum.GetValues<Permission>().ToList();
        }

        var granted = await db.UserPermissions
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.Permission)
            .ToListAsync(ct);

        // Uprawnienia zarządzające działają tylko razem z wymaganymi (np. MediaView).
        return granted
            .Where(p => PermissionRules.Requires(p).All(granted.Contains))
            .ToList();
    }
}