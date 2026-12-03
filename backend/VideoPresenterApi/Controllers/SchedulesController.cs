using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VideoPresenterApi.Contracts;
using VideoPresenterApi.Models;
using VideoPresenterApi.Security;
using VideoPresenterApi.Services;

namespace VideoPresenterApi.Controllers;

[ApiController]
[Route("api/schedules")]
[Authorize]
public sealed class SchedulesController(ISchedulesService service) : ControllerBase
{
    [RequirePermission(Permission.PlaylistsManage, Permission.MediaView)]
    [HttpGet(Name = "GetAllSchedules")]
    public async Task<IActionResult> GetAll(CancellationToken ct)
    {
        return Ok((await service.GetAllAsync(ct)).Select(ScheduleResponse.From));
    }

    [RequirePermission(Permission.PlaylistsManage, Permission.MediaView)]
    [HttpGet("{id:guid}", Name = "GetSchedule")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var schedule = await service.GetAsync(id, ct);
        return schedule is null ? NotFound() : Ok(ScheduleResponse.From(schedule));
    }

    [RequirePermission(Permission.PlaylistsManage, Permission.MediaView)]
    [HttpPost(Name = "CreateSchedule")]
    [ProducesResponseType(typeof(ScheduleResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(ScheduleRequest request, CancellationToken ct)
    {
        var result = await service.CreateAsync(request, ct);
        return result.Status == ServiceStatus.Ok
            ? CreatedAtRoute("GetSchedule", new { id = result.Value!.Id }, ScheduleResponse.From(result.Value))
            : Error(result);
    }

    [RequirePermission(Permission.PlaylistsManage, Permission.MediaView)]
    [HttpPut("{id:guid}", Name = "UpdateSchedule")]
    [ProducesResponseType(typeof(ScheduleResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Update(Guid id, ScheduleRequest request, CancellationToken ct)
    {
        var result = await service.UpdateAsync(id, request, ct);
        return result.Status == ServiceStatus.Ok ? Ok(ScheduleResponse.From(result.Value!)) : Error(result);
    }

    [RequirePermission(Permission.PlaylistsManage, Permission.MediaView)]
    [HttpDelete("{id:guid}", Name = "DeleteSchedule")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        return await service.DeleteAsync(id, ct) ? NoContent() : NotFound();
    }

    /// <summary>Harmonogramy przypisane do zalogowanego urządzenia (domyślnie tylko trwające i przyszłe).</summary>
    [HttpGet("device", Name = "GetDeviceSchedules")]
    [ProducesResponseType(typeof(IEnumerable<DeviceScheduleResponse>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetForDevice([FromQuery] bool includePast, CancellationToken ct)
    {
        if (!IsTokenType("device") || !Guid.TryParse(User.FindFirstValue("sub"), out var deviceId))
            return Forbid();
        var schedules = await service.GetForDeviceAsync(deviceId, includePast, ct);
        return Ok(schedules.Select(DeviceScheduleResponse.From));
    }

    private IActionResult Error(ServiceResult<Models.Schedule> r) => r.Status switch
    {
        ServiceStatus.NotFound => NotFound(),
        ServiceStatus.Conflict => Conflict(new { error = r.Message, conflicts = r.Conflicts }),
        _ => BadRequest(new { error = r.Message })
    };

    private bool IsTokenType(string type) => User.FindFirstValue("token_type") == type;
}
