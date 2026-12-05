# Reports the default speaker's mute state and volume every 2 seconds, one line
# each: "<muted True|False> <volume 0-1>", or "none 0" when there is no speaker.
# Started by main.js with the app's process id.
param([int]$ParentId = 0)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i(); int j(); int k();
  int GetMasterVolumeLevelScalar(out float level);
  int l(); int m(); int n(); int o(); int p();
  int GetMute(out bool mute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid iid, int ctx, IntPtr p, out IAudioEndpointVolume v); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
public static class Speaker {
  public static string State() {
    try {
      var en = (IMMDeviceEnumerator)new MMDeviceEnumerator(); IMMDevice d;
      if (en.GetDefaultAudioEndpoint(0, 1, out d) != 0 || d == null) return "none 0";
      var iid = typeof(IAudioEndpointVolume).GUID; IAudioEndpointVolume v;
      Marshal.ThrowExceptionForHR(d.Activate(ref iid, 23, IntPtr.Zero, out v));
      bool mute; float level; v.GetMute(out mute); v.GetMasterVolumeLevelScalar(out level);
      return mute + " " + level.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
    } catch { return "none 0"; }
  }
}
'@
while ($true) {
  # stop once the app is gone (even if it was killed): the pipe breaks or its process ends
  try { [Console]::Out.WriteLine([Speaker]::State()); [Console]::Out.Flush() } catch { exit }
  if ($ParentId -and -not (Get-Process -Id $ParentId -ErrorAction SilentlyContinue)) { exit }
  Start-Sleep -Seconds 2
}
