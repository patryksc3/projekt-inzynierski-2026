using System.Collections.Concurrent;

namespace VideoPresenterApi.Services;

public sealed record HeartbeatMeasurementDto(
    DateTime TimestampUtc,
    double? TemperatureC,
    double CpuPercent,
    double RamPercent,
    string? CurrentMediaId
);

public sealed record HeartbeatReportRequest(
    double? TemperatureC,
    double CpuPercent,
    double RamPercent,
    DateTime? TimestampUtc,
    string? CurrentMediaId
);

public interface IHeartbeatStore
{
    void AddMeasurement(Guid deviceId, HeartbeatMeasurementDto measurement);
    IReadOnlyList<HeartbeatMeasurementDto> GetMeasurements(Guid deviceId);
    IReadOnlyDictionary<Guid, IReadOnlyList<HeartbeatMeasurementDto>> GetAllMeasurements();
}

public sealed class InMemoryHeartbeatStore : IHeartbeatStore
{
    private const int MaxEntriesPerDevice = 60;
    private readonly ConcurrentDictionary<Guid, List<HeartbeatMeasurementDto>> _measurements = new();

    public void AddMeasurement(Guid deviceId, HeartbeatMeasurementDto measurement)
    {
        var history = _measurements.GetOrAdd(deviceId, _ => new List<HeartbeatMeasurementDto>());
        lock (history)
        {
            history.Add(measurement);
            if (history.Count > MaxEntriesPerDevice)
            {
                history.RemoveRange(0, history.Count - MaxEntriesPerDevice);
            }
        }
    }

    public IReadOnlyList<HeartbeatMeasurementDto> GetMeasurements(Guid deviceId)
    {
        if (!_measurements.TryGetValue(deviceId, out var history))
        {
            return Array.Empty<HeartbeatMeasurementDto>();
        }

        lock (history)
        {
            return history.ToList();
        }
    }

    public IReadOnlyDictionary<Guid, IReadOnlyList<HeartbeatMeasurementDto>> GetAllMeasurements()
    {
        var snapshot = new Dictionary<Guid, IReadOnlyList<HeartbeatMeasurementDto>>();
        foreach (var (deviceId, history) in _measurements)
        {
            lock (history)
            {
                snapshot[deviceId] = history.ToList();
            }
        }

        return snapshot;
    }
}