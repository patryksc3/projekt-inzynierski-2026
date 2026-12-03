using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using VideoPresenterApi.Contracts;
using VideoPresenterApi.Models;
using VideoPresenterApi.Security;
using VideoPresenterApi.Services;

namespace VideoPresenterApi.Controllers;

[ApiController]
[Route("api/media")]
[Authorize]
public sealed class MediaController(
    IMediaService mediaService,
    IUserPermissionService permissionService) : ControllerBase
{
    [RequirePermission(Permission.MediaManage, Permission.MediaView)]
    [HttpPost(Name = "UploadMedia")]
    [Consumes("multipart/form-data")]
    [ProducesResponseType(typeof(MediaItemResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status413PayloadTooLarge)]
    public async Task<IActionResult> Upload(IFormFile file, CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var result = await mediaService.UploadAsync(file, userId, cancellationToken);
        return result.Error switch
        {
            UploadError.None => CreatedAtRoute("GetMedia", new { id = result.Item!.Id }, MediaItemResponse.From(result.Item)),
            UploadError.TooLarge => StatusCode(StatusCodes.Status413PayloadTooLarge, new { error = result.Message }),
            _ => BadRequest(new { error = result.Message })
        };
    }

    [RequirePermission(Permission.MediaView)]
    [HttpGet(Name = "GetAllMedia")]
    [ProducesResponseType(typeof(IEnumerable<MediaItemResponse>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var items = await mediaService.GetAllAsync(cancellationToken);
        return Ok(items.Select(MediaItemResponse.From));
    }

    [RequirePermission(Permission.MediaView)]
    [HttpGet("{id:guid}", Name = "GetMedia")]
    [ProducesResponseType(typeof(MediaItemResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(Guid id, CancellationToken cancellationToken)
    {
        var item = await mediaService.GetAsync(id, cancellationToken);
        return item is null ? NotFound() : Ok(MediaItemResponse.From(item));
    }

    [RequirePermission(Permission.MediaManage, Permission.MediaView)]
    [HttpDelete("{id:guid}", Name = "DeleteMedia")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var result = await mediaService.DeleteAsync(id, cancellationToken);
        if (!result.Found)
        {
            return NotFound();
        }

        return result.InUse
            ? Conflict(new
            {
                error = $"Nie można usunąć pliku, jest używany w playlistach: {string.Join(", ", result.UsedInPlaylists)}.",
                playlists = result.UsedInPlaylists
            })
            : NoContent();
    }

    [HttpGet("{id:guid}/content", Name = "GetMediaContent")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetContent(Guid id, CancellationToken cancellationToken)
    {
        var tokenType = User.FindFirstValue("token_type");
        if (tokenType == "user")
        {
            if (!Guid.TryParse(User.FindFirstValue("sub"), out var userId) ||
                !await permissionService.HasAllAsync(userId, [Permission.MediaView], cancellationToken))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "Brak wymaganych uprawnień." });
            }
        }
        else if (tokenType != "device")
        {
            return Forbid();
        }

        var item = await mediaService.GetAsync(id, cancellationToken);
        var stream = item is null ? null : mediaService.OpenContent(item);
        if (item is null || stream is null)
        {
            return NotFound();
        }

        return File(
            stream,
            item.ContentType,
            item.CreatedAt,
            new EntityTagHeaderValue($"\"{item.Sha256}\""),
            enableRangeProcessing: true);
    }

    private bool IsUserToken() => User.FindFirstValue("token_type") == "user";

    private bool TryGetUserId(out Guid userId)
    {
        userId = Guid.Empty;
        return IsUserToken() && Guid.TryParse(User.FindFirstValue("sub"), out userId);
    }
}
