namespace FanSpeed;

static class Sampling
{
    // Target one poll per second including driver work. Give slower devices
    // a break between reads instead of immediately trying to catch up.
    public static int Delay(long elapsedMs) =>
        (int)Math.Clamp(Math.Max(1000 - elapsedMs, elapsedMs / 3), 250, 1000);
}
