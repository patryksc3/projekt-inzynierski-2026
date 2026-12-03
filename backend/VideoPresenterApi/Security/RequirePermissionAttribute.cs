using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using VideoPresenterApi.Models;
using VideoPresenterApi.Services;

namespace VideoPresenterApi.Security;

/// <summary>
/// Dopuszcza wyłącznie tokeny użytkownika, które mają wszystkie wskazane uprawnienia
/// (sprawdzane w bazie, więc odebranie uprawnienia działa od razu).
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequirePermissionAttribute(params Permission[] permissions)
    : Attribute, IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var user = context.HttpContext.User;
        if (user.Identity?.IsAuthenticated != true)
        {
            context.Result = new UnauthorizedResult();
            return;
        }

        if (user.FindFirstValue("token_type") != "user" ||
            !Guid.TryParse(user.FindFirstValue("sub"), out var userId))
        {
            context.Result = new ForbidResult();
            return;
        }

        var service = context.HttpContext.RequestServices.GetRequiredService<IUserPermissionService>();
        if (!await service.HasAllAsync(userId, permissions, context.HttpContext.RequestAborted))
        {
            context.Result = new ObjectResult(new { error = "Brak wymaganych uprawnień." })
            {
                StatusCode = StatusCodes.Status403Forbidden
            };
        }
    }
}

/// <summary>Tylko konto root.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequireRootAttribute : Attribute, IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var user = context.HttpContext.User;
        if (user.Identity?.IsAuthenticated != true)
        {
            context.Result = new UnauthorizedResult();
            return;
        }

        if (user.FindFirstValue("token_type") != "user" ||
            !Guid.TryParse(user.FindFirstValue("sub"), out var userId))
        {
            context.Result = new ForbidResult();
            return;
        }

        var service = context.HttpContext.RequestServices.GetRequiredService<IUserPermissionService>();
        if (!await service.IsRootAsync(userId, context.HttpContext.RequestAborted))
        {
            context.Result = new ObjectResult(new { error = "Wymagane konto root." })
            {
                StatusCode = StatusCodes.Status403Forbidden
            };
        }
    }
}
